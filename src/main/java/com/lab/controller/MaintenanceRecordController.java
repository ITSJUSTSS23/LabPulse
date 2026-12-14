package com.lab.controller;

import com.lab.dto.CompleteMaintenanceRequest;
import com.lab.dto.MaintenanceRequest;
import com.lab.model.MaintenanceRecord;
import com.lab.service.MaintenanceRecordService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/maintenance")
public class MaintenanceRecordController {

    private final MaintenanceRecordService maintenanceRecordService;

    public MaintenanceRecordController(MaintenanceRecordService maintenanceRecordService) {
        this.maintenanceRecordService = maintenanceRecordService;
    }

    @PostMapping("/send")
    @PreAuthorize("hasAnyRole('ADMIN', 'LAB_ASSISTANT')")
    public ResponseEntity<MaintenanceRecord> sendToMaintenance(@Valid @RequestBody MaintenanceRequest request) {
        MaintenanceRecord record = maintenanceRecordService.sendToMaintenance(
                request.getEquipmentId(), request.getReason(), request.getDescription());
        return new ResponseEntity<>(record, HttpStatus.CREATED);
    }

    @PostMapping("/{id}/complete")
    @PreAuthorize("hasAnyRole('ADMIN', 'LAB_ASSISTANT')")
    public ResponseEntity<MaintenanceRecord> completeMaintenance(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) CompleteMaintenanceRequest request) {
        String status = (request != null && request.getEquipmentStatus() != null)
                ? request.getEquipmentStatus()
                : "AVAILABLE";
        return ResponseEntity.ok(maintenanceRecordService.completeMaintenance(id, status));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'LAB_ASSISTANT')")
    public ResponseEntity<List<MaintenanceRecord>> getAllMaintenanceRecords() {
        return ResponseEntity.ok(maintenanceRecordService.getAllMaintenanceRecords());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'LAB_ASSISTANT')")
    public ResponseEntity<MaintenanceRecord> getMaintenanceRecordById(@PathVariable Long id) {
        return ResponseEntity.ok(maintenanceRecordService.getMaintenanceRecordById(id));
    }
}
