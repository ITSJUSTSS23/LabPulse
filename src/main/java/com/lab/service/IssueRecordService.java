package com.lab.service;

import com.lab.exception.InvalidOperationException;
import com.lab.exception.ResourceNotFoundException;
import com.lab.model.Equipment;
import com.lab.model.IssueRecord;
import com.lab.model.User;
import com.lab.repository.EquipmentRepository;
import com.lab.repository.IssueRecordRepository;
import com.lab.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

@Service
public class IssueRecordService {

    private final IssueRecordRepository issueRecordRepository;
    private final EquipmentRepository equipmentRepository;
    private final UserRepository userRepository;

    public IssueRecordService(IssueRecordRepository issueRecordRepository,
                              EquipmentRepository equipmentRepository,
                              UserRepository userRepository) {
        this.issueRecordRepository = issueRecordRepository;
        this.equipmentRepository = equipmentRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public IssueRecord issueEquipment(Long userId, Long equipmentId, Integer quantity, LocalDate dueDate) {
        if (quantity == null || quantity <= 0) {
            throw new InvalidOperationException("Quantity must be at least 1");
        }
        if (dueDate == null) {
            throw new InvalidOperationException("Due date is required");
        }
        if (dueDate.isBefore(LocalDate.now())) {
            throw new InvalidOperationException("Due date cannot be in the past");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Equipment equipment = equipmentRepository.findById(equipmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Equipment not found"));

        if ("MAINTENANCE".equalsIgnoreCase(equipment.getStatus())) {
            throw new InvalidOperationException("Equipment under maintenance cannot be issued");
        }
        if (!"AVAILABLE".equalsIgnoreCase(equipment.getStatus())) {
            throw new InvalidOperationException("Equipment is not available for issuing");
        }
        if (equipment.getAvailableQuantity() < quantity) {
            throw new InvalidOperationException("Insufficient quantity available");
        }

        equipment.setAvailableQuantity(equipment.getAvailableQuantity() - quantity);
        equipmentRepository.save(equipment);

        IssueRecord issueRecord = new IssueRecord();
        issueRecord.setUser(user);
        issueRecord.setEquipment(equipment);
        issueRecord.setQuantity(quantity);
        issueRecord.setIssueDate(LocalDate.now());
        issueRecord.setDueDate(dueDate);
        issueRecord.setStatus("ISSUED");

        return issueRecordRepository.save(issueRecord);
    }

    @Transactional
    public IssueRecord returnEquipment(Long issueId) {
        IssueRecord issueRecord = issueRecordRepository.findById(issueId)
                .orElseThrow(() -> new ResourceNotFoundException("Issue record not found"));

        if ("RETURNED".equalsIgnoreCase(issueRecord.getStatus())) {
            throw new InvalidOperationException("Equipment already returned");
        }

        Equipment equipment = issueRecord.getEquipment();
        int restoredAvailable = Math.min(
                equipment.getQuantity(),
                equipment.getAvailableQuantity() + issueRecord.getQuantity()
        );
        equipment.setAvailableQuantity(restoredAvailable);
        equipmentRepository.save(equipment);

        issueRecord.setReturnDate(LocalDate.now());
        issueRecord.setStatus("RETURNED");

        return issueRecordRepository.save(issueRecord);
    }

    @Transactional(readOnly = true)
    public List<IssueRecord> getAllIssueRecords() {
        return issueRecordRepository.findAllByOrderByIssueIdDesc();
    }

    @Transactional(readOnly = true)
    public List<IssueRecord> getIssueRecordsByUserEmail(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return issueRecordRepository.findByUser_UserIdOrderByIssueIdDesc(user.getUserId());
    }

    @Transactional(readOnly = true)
    public IssueRecord getIssueRecordById(Long issueId) {
        return issueRecordRepository.findById(issueId)
                .orElseThrow(() -> new ResourceNotFoundException("Issue record not found"));
    }
}
