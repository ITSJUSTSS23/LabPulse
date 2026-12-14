package com.lab.service;

import com.lab.dto.EquipmentRequest;
import com.lab.exception.InvalidOperationException;
import com.lab.exception.ResourceNotFoundException;
import com.lab.model.Equipment;
import com.lab.repository.EquipmentRepository;
import com.lab.repository.IssueRecordRepository;
import com.lab.repository.MaintenanceRecordRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class EquipmentService {

    private final EquipmentRepository equipmentRepository;
    private final IssueRecordRepository issueRecordRepository;
    private final MaintenanceRecordRepository maintenanceRecordRepository;

    public EquipmentService(EquipmentRepository equipmentRepository,
                            IssueRecordRepository issueRecordRepository,
                            MaintenanceRecordRepository maintenanceRecordRepository) {
        this.equipmentRepository = equipmentRepository;
        this.issueRecordRepository = issueRecordRepository;
        this.maintenanceRecordRepository = maintenanceRecordRepository;
    }

    @Transactional
    public Equipment createEquipment(EquipmentRequest request) {
        int quantity = request.getQuantity();
        int available = request.getAvailableQuantity() != null ? request.getAvailableQuantity() : quantity;
        if (available > quantity) {
            throw new InvalidOperationException("Available quantity cannot exceed total quantity");
        }

        Equipment equipment = new Equipment();
        equipment.setEquipmentName(request.getEquipmentName().trim());
        equipment.setCategory(request.getCategory().trim());
        equipment.setQuantity(quantity);
        equipment.setAvailableQuantity(available);
        equipment.setLocation(trimToNull(request.getLocation()));
        equipment.setCondition(trimToNull(request.getCondition()));
        equipment.setStatus(request.getStatus().trim().toUpperCase());
        equipment.setPurchaseDate(request.getPurchaseDate());

        return equipmentRepository.save(equipment);
    }

    public Equipment getEquipmentById(Long id) {
        return equipmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Equipment not found with id: " + id));
    }

    public List<Equipment> getAllEquipment() {
        return equipmentRepository.findAll();
    }

    @Transactional
    public Equipment updateEquipment(Long id, EquipmentRequest request) {
        Equipment equipment = getEquipmentById(id);

        int diff = request.getQuantity() - equipment.getQuantity();
        int newAvailable = equipment.getAvailableQuantity() + diff;

        if (newAvailable < 0) {
            throw new InvalidOperationException("Equipment availability cannot become negative");
        }
        if (newAvailable > request.getQuantity()) {
            newAvailable = request.getQuantity();
        }

        equipment.setEquipmentName(request.getEquipmentName().trim());
        equipment.setCategory(request.getCategory().trim());
        equipment.setQuantity(request.getQuantity());
        equipment.setAvailableQuantity(newAvailable);
        equipment.setLocation(trimToNull(request.getLocation()));
        equipment.setCondition(trimToNull(request.getCondition()));
        equipment.setStatus(request.getStatus().trim().toUpperCase());
        equipment.setPurchaseDate(request.getPurchaseDate());

        return equipmentRepository.save(equipment);
    }

    @Transactional
    public void deleteEquipment(Long id) {
        Equipment equipment = getEquipmentById(id);
        if (issueRecordRepository.existsByEquipment_EquipmentIdAndStatus(id, "ISSUED")) {
            throw new InvalidOperationException("Cannot delete equipment with active issued records");
        }
        if (maintenanceRecordRepository.existsByEquipment_EquipmentIdAndStatus(id, "IN_MAINTENANCE")) {
            throw new InvalidOperationException("Cannot delete equipment currently in maintenance");
        }
        equipmentRepository.delete(equipment);
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
