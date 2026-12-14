package com.lab;

import com.lab.dto.EquipmentRequest;
import com.lab.dto.UserRequest;
import com.lab.exception.InvalidOperationException;
import com.lab.model.Equipment;
import com.lab.model.IssueRecord;
import com.lab.model.MaintenanceRecord;
import com.lab.model.User;
import com.lab.repository.EquipmentRepository;
import com.lab.repository.IssueRecordRepository;
import com.lab.repository.MaintenanceRecordRepository;
import com.lab.repository.UserRepository;
import com.lab.service.EquipmentService;
import com.lab.service.IssueRecordService;
import com.lab.service.MaintenanceRecordService;
import com.lab.service.UserService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LabBusinessRulesTest {

    @Mock private EquipmentRepository equipmentRepository;
    @Mock private IssueRecordRepository issueRecordRepository;
    @Mock private MaintenanceRecordRepository maintenanceRecordRepository;
    @Mock private UserRepository userRepository;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @InjectMocks private EquipmentService equipmentService;
    @InjectMocks private IssueRecordService issueRecordService;
    @InjectMocks private MaintenanceRecordService maintenanceRecordService;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void updateEquipment_recalculatesAvailabilityAndRejectsNegative() {
        Equipment existing = new Equipment();
        existing.setEquipmentId(1L);
        existing.setEquipmentName("Oscilloscope");
        existing.setCategory("Electronics");
        existing.setQuantity(10);
        existing.setAvailableQuantity(4); // 6 currently issued
        existing.setStatus("AVAILABLE");

        when(equipmentRepository.findById(1L)).thenReturn(Optional.of(existing));
        when(equipmentRepository.save(any(Equipment.class))).thenAnswer(inv -> inv.getArgument(0));

        EquipmentRequest validReq = new EquipmentRequest();
        validReq.setEquipmentName("Oscilloscope");
        validReq.setCategory("Electronics");
        validReq.setQuantity(8);
        validReq.setStatus("AVAILABLE");

        Equipment updated = equipmentService.updateEquipment(1L, validReq);
        assertEquals(8, updated.getQuantity());
        assertEquals(2, updated.getAvailableQuantity());

        EquipmentRequest invalidReq = new EquipmentRequest();
        invalidReq.setEquipmentName("Oscilloscope");
        invalidReq.setCategory("Electronics");
        invalidReq.setQuantity(1); // 2 + (1 - 8) = -5 -> invalid
        invalidReq.setStatus("AVAILABLE");

        assertThrows(InvalidOperationException.class, () -> equipmentService.updateEquipment(1L, invalidReq));
    }

    @Test
    void deleteEquipment_blocksWhenActiveIssuedOrMaintenanceExists() {
        Equipment eq = new Equipment();
        eq.setEquipmentId(2L);
        when(equipmentRepository.findById(2L)).thenReturn(Optional.of(eq));
        when(issueRecordRepository.existsByEquipment_EquipmentIdAndStatus(2L, "ISSUED")).thenReturn(true);

        assertThrows(InvalidOperationException.class, () -> equipmentService.deleteEquipment(2L));
        verify(equipmentRepository, never()).delete(any());
    }

    @Test
    void issueAndReturnEquipment_enforcesRulesAndUpdatesAvailability() {
        User student = new User();
        student.setUserId(10L);
        student.setEmail("student@lab.com");

        Equipment microscope = new Equipment();
        microscope.setEquipmentId(5L);
        microscope.setEquipmentName("Microscope");
        microscope.setQuantity(5);
        microscope.setAvailableQuantity(3);
        microscope.setStatus("AVAILABLE");

        when(userRepository.findById(10L)).thenReturn(Optional.of(student));
        when(equipmentRepository.findById(5L)).thenReturn(Optional.of(microscope));
        when(equipmentRepository.save(any(Equipment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(issueRecordRepository.save(any(IssueRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        // Past due date rejected
        assertThrows(InvalidOperationException.class,
                () -> issueRecordService.issueEquipment(10L, 5L, 1, LocalDate.now().minusDays(1)));

        // Insufficient quantity rejected
        assertThrows(InvalidOperationException.class,
                () -> issueRecordService.issueEquipment(10L, 5L, 4, LocalDate.now().plusDays(2)));

        // Valid issue decrements availability
        IssueRecord issued = issueRecordService.issueEquipment(10L, 5L, 2, LocalDate.now().plusDays(3));
        assertEquals("ISSUED", issued.getStatus());
        assertEquals(1, microscope.getAvailableQuantity());

        // Return restores availability and blocks double-return
        when(issueRecordRepository.findById(99L)).thenReturn(Optional.of(issued));
        IssueRecord returned = issueRecordService.returnEquipment(99L);
        assertEquals("RETURNED", returned.getStatus());
        assertEquals(3, microscope.getAvailableQuantity());
        assertThrows(InvalidOperationException.class, () -> issueRecordService.returnEquipment(99L));
    }

    @Test
    void issueEquipment_blocksEquipmentUnderMaintenance() {
        User student = new User();
        student.setUserId(10L);
        Equipment eq = new Equipment();
        eq.setEquipmentId(7L);
        eq.setStatus("MAINTENANCE");
        eq.setAvailableQuantity(2);

        when(userRepository.findById(10L)).thenReturn(Optional.of(student));
        when(equipmentRepository.findById(7L)).thenReturn(Optional.of(eq));

        assertThrows(InvalidOperationException.class,
                () -> issueRecordService.issueEquipment(10L, 7L, 1, LocalDate.now().plusDays(1)));
    }

    @Test
    void maintenanceWorkflow_transitionsEquipmentAndBlocksDuplicateCompletion() {
        Equipment eq = new Equipment();
        eq.setEquipmentId(3L);
        eq.setStatus("AVAILABLE");

        when(equipmentRepository.findById(3L)).thenReturn(Optional.of(eq));
        when(maintenanceRecordRepository.existsByEquipment_EquipmentIdAndStatus(3L, "IN_MAINTENANCE")).thenReturn(false);
        when(equipmentRepository.save(any(Equipment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(maintenanceRecordRepository.save(any(MaintenanceRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        MaintenanceRecord record = maintenanceRecordService.sendToMaintenance(3L, "Calibration", "Annual check");
        assertEquals("IN_MAINTENANCE", record.getStatus());
        assertEquals("MAINTENANCE", eq.getStatus());

        when(maintenanceRecordRepository.findById(50L)).thenReturn(Optional.of(record));
        MaintenanceRecord completed = maintenanceRecordService.completeMaintenance(50L, "AVAILABLE");
        assertEquals("COMPLETED", completed.getStatus());
        assertEquals("AVAILABLE", eq.getStatus());

        assertThrows(InvalidOperationException.class, () -> maintenanceRecordService.completeMaintenance(50L, "AVAILABLE"));
    }

    @Test
    void userService_hashesPasswordsAndPreventsSelfOrActiveLoanDeletion() {
        UserService userService = new UserService(userRepository, issueRecordRepository, passwordEncoder);

        UserRequest req = new UserRequest();
        req.setName("Lab Assistant");
        req.setEmail("Assistant@Lab.com");
        req.setRole("lab_assistant");
        req.setPassword("secret123");

        when(userRepository.existsByEmailIgnoreCase("assistant@lab.com")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User created = userService.createUser(req);
        assertEquals("assistant@lab.com", created.getEmail());
        assertEquals("LAB_ASSISTANT", created.getRole());
        assertNotEquals("secret123", created.getPassword());
        assertTrue(passwordEncoder.matches("secret123", created.getPassword()));

        created.setUserId(42L);
        when(userRepository.findById(42L)).thenReturn(Optional.of(created));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("assistant@lab.com", "n/a"));
        assertThrows(InvalidOperationException.class, () -> userService.deleteUser(42L));

        SecurityContextHolder.clearContext();
        when(issueRecordRepository.existsByUser_UserIdAndStatus(42L, "ISSUED")).thenReturn(true);
        assertThrows(InvalidOperationException.class, () -> userService.deleteUser(42L));
    }
}
