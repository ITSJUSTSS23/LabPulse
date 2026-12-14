package com.lab.config;

import com.lab.model.User;
import com.lab.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.init.admin.email:admin@lab.com}")
    private String adminEmail;

    @Value("${app.init.admin.password:}")
    private String adminPassword;

    public DataInitializer(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        try {
            if (userRepository.count() == 0) {
                if (adminPassword != null && !adminPassword.trim().isEmpty()) {
                    User admin = new User();
                    admin.setName("Admin User");
                    admin.setEmail(adminEmail.trim().toLowerCase());
                    admin.setPassword(passwordEncoder.encode(adminPassword));
                    admin.setRole("ADMIN");
                    admin.setDepartment("Laboratory Administration");
                    userRepository.save(admin);
                    System.out.println(">>> [DataInitializer] Created initial admin account for: " + admin.getEmail());
                } else {
                    System.out.println(">>> [DataInitializer] No users found. Set APP_INIT_ADMIN_PASSWORD to auto-create an initial admin.");
                }
            }
        } catch (Exception e) {
            System.err.println(">>> [DataInitializer] Warning: could not check/initialize admin user: " + e.getMessage());
        }
    }
}
