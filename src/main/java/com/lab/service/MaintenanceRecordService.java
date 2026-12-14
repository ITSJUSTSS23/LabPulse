package com.lab.service;

import com.lab.exception.InvalidOperationException;
import com.lab.exception.ResourceNotFoundException;
import com.lab.model.Equipment;
import com.lab.model.MaintenanceRecord;
import com.lab.repository.EquipmentRepository;
import com.lab.repository.MaintenanceRecordRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

@Service
public class MaintenanceRecordService {

    private static final Set<String> ALLOWED_COMPLETION_STATUSES = Set.of("AVAILABLE", "RETIRED", "MAINTENANCE");

    private final MaintenanceRecordRepository maintenanceRecordRepository;
    private final EquipmentRepository equipmentRepository;

    public MaintenanceRecordService(MaintenanceRecordRepository maintenanceRecordRepository,
                                    EquipmentRepository equipmentRepository) {
        this.maintenanceRecordRepository = maintenanceRecordRepository;
        this.equipmentRepository = equipmentRepository;
    }

    @Transactional
    public MaintenanceRecord sendToMaintenance(Long equipmentId, String reason, String description) {
        if (reason == null || reason.trim().isEmpty()) {
            throw new InvalidOperationException("Maintenance reason is required");
        }

        Equipment equipment = equipmentRepository.findById(equipmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Equipment not found"));

        if ("MAINTENANCE".equalsIgnoreCase(equipment.getStatus())
                || maintenanceRecordRepository.existsByEquipment_EquipmentIdAndStatus(equipmentId, "IN_MAINTENANCE")) {
            throw new InvalidOperationException("Equipment is already under maintenance");
        }

        equipment.setStatus("MAINTENANCE");
        equipmentRepository.save(equipment);

        MaintenanceRecord record = new MaintenanceRecord();
        record.setEquipment(equipment);
        record.setReason(reason.trim());
        record.setDescription(description != null && !description.trim().isEmpty() ? description.trim() : null);
        record.setMaintenanceDate(LocalDate.now());
        record.setStatus("IN_MAINTENANCE");

        return maintenanceRecordRepository.save(record);
    }

    @Transactional
    public MaintenanceRecord completeMaintenance(Long maintenanceId, String equipmentStatus) {
        MaintenanceRecord record = maintenanceRecordRepository.findById(maintenanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Maintenance record not found"));

        if ("COMPLETED".equalsIgnoreCase(record.getStatus())) {
            throw new InvalidOperationException("Maintenance already completed");
        }

        String targetStatus = (equipmentStatus != null && !equipmentStatus.trim().isEmpty())
                ? equipmentStatus.trim().toUpperCase()
                : "AVAILABLE";

        if (!ALLOWED_COMPLETION_STATUSES.contains(targetStatus)) {
            throw new InvalidOperationException("Invalid completion equipment status: " + targetStatus);
        }

        record.setStatus("COMPLETED");

        Equipment equipment = record.getEquipment();
        equipment.setStatus(targetStatus);
        equipmentRepository.save(equipment);

        return maintenanceRecordRepository.save(record);
    }

    @Transactional(readOnly = true)
    public List<MaintenanceRecord> getAllMaintenanceRecords() {
        return maintenanceRecordRepository.findAllByOrderByMaintenanceIdDesc();
    }

    @Transactional(readOnly = true)
    public MaintenanceRecord getMaintenanceRecordById(Long maintenanceId) {
        return maintenanceRecordRepository.findById(maintenanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Maintenance record not found"));
    }
}
