package com.lab.service;

import com.lab.dto.UserRequest;
import com.lab.exception.InvalidOperationException;
import com.lab.exception.ResourceNotFoundException;
import com.lab.model.User;
import com.lab.repository.IssueRecordRepository;
import com.lab.repository.UserRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class UserService {

    private static final Set<String> ALLOWED_ROLES = Set.of("ADMIN", "LAB_ASSISTANT", "STUDENT");

    private final UserRepository userRepository;
    private final IssueRecordRepository issueRecordRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(UserRepository userRepository,
                       IssueRecordRepository issueRecordRepository,
                       PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.issueRecordRepository = issueRecordRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public User createUser(UserRequest request) {
        String normalizedEmail = request.getEmail().trim().toLowerCase();
        String normalizedRole = normalizeRole(request.getRole());

        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new InvalidOperationException("A user with this email already exists");
        }

        String rawPassword = request.getPassword();
        if ("ADMIN".equals(normalizedRole) || "LAB_ASSISTANT".equals(normalizedRole)) {
            if (rawPassword == null || rawPassword.trim().length() < 6) {
                throw new IllegalArgumentException("Password must be at least 6 characters for Admin and Lab Assistant accounts");
            }
        } else if (rawPassword != null && !rawPassword.trim().isEmpty() && rawPassword.trim().length() < 6) {
            throw new IllegalArgumentException("Password must be at least 6 characters");
        }

        User user = new User();
        user.setName(request.getName().trim());
        user.setEmail(normalizedEmail);
        user.setRole(normalizedRole);
        user.setStudentId("STUDENT".equals(normalizedRole) ? trimToNull(request.getStudentId()) : null);
        user.setDepartment(trimToNull(request.getDepartment()));
        user.setClassDivision(trimToNull(request.getClassDivision()));

        String passwordToEncode = (rawPassword != null && !rawPassword.trim().isEmpty())
                ? rawPassword
                : UUID.randomUUID().toString();
        user.setPassword(passwordEncoder.encode(passwordToEncode));

        return userRepository.save(user);
    }

    public User getUserById(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + id));
    }

    public User getUserByEmail(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    public List<User> getAllUsers() {
        return userRepository.findAll();
    }

    @Transactional
    public User updateUser(Long id, UserRequest request) {
        User user = getUserById(id);
        String normalizedEmail = request.getEmail().trim().toLowerCase();
        String normalizedRole = normalizeRole(request.getRole());

        if (userRepository.existsByEmailIgnoreCaseAndUserIdNot(normalizedEmail, id)) {
            throw new InvalidOperationException("Another user with this email already exists");
        }

        String rawPassword = request.getPassword();
        if (rawPassword != null && !rawPassword.trim().isEmpty()) {
            if (rawPassword.trim().length() < 6) {
                throw new IllegalArgumentException("Password must be at least 6 characters");
            }
            user.setPassword(passwordEncoder.encode(rawPassword));
        }

        user.setName(request.getName().trim());
        user.setEmail(normalizedEmail);
        user.setRole(normalizedRole);
        user.setStudentId("STUDENT".equals(normalizedRole) ? trimToNull(request.getStudentId()) : null);
        user.setDepartment(trimToNull(request.getDepartment()));
        user.setClassDivision(trimToNull(request.getClassDivision()));

        return userRepository.save(user);
    }

    @Transactional
    public void deleteUser(Long id) {
        User user = getUserById(id);
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getName() != null && auth.getName().equalsIgnoreCase(user.getEmail())) {
            throw new InvalidOperationException("You cannot delete your own currently logged-in account");
        }
        if (issueRecordRepository.existsByUser_UserIdAndStatus(id, "ISSUED")) {
            throw new InvalidOperationException("Cannot delete user with active issued equipment");
        }
        userRepository.delete(user);
    }

    private String normalizeRole(String role) {
        if (role == null || role.trim().isEmpty()) {
            throw new IllegalArgumentException("Role is required");
        }
        String normalized = role.trim().toUpperCase();
        if (!ALLOWED_ROLES.contains(normalized)) {
            throw new IllegalArgumentException("Role must be ADMIN, LAB_ASSISTANT, or STUDENT");
        }
        return normalized;
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
