package com.lab.controller;

import com.lab.dto.IssueRequest;
import com.lab.model.IssueRecord;
import com.lab.service.IssueRecordService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/issues")
public class IssueRecordController {

    private final IssueRecordService issueRecordService;

    public IssueRecordController(IssueRecordService issueRecordService) {
        this.issueRecordService = issueRecordService;
    }

    @PostMapping("/issue")
    @PreAuthorize("hasAnyRole('ADMIN', 'LAB_ASSISTANT')")
    public ResponseEntity<IssueRecord> issueEquipment(@Valid @RequestBody IssueRequest request) {
        IssueRecord record = issueRecordService.issueEquipment(
                request.getUserId(), request.getEquipmentId(), request.getQuantity(), request.getDueDate());
        return new ResponseEntity<>(record, HttpStatus.CREATED);
    }

    @PostMapping("/{id}/return")
    @PreAuthorize("hasAnyRole('ADMIN', 'LAB_ASSISTANT')")
    public ResponseEntity<IssueRecord> returnEquipment(@PathVariable Long id) {
        return ResponseEntity.ok(issueRecordService.returnEquipment(id));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'LAB_ASSISTANT', 'STUDENT')")
    public ResponseEntity<List<IssueRecord>> getAllIssueRecords(Authentication authentication) {
        if (isStudentOnly(authentication)) {
            return ResponseEntity.ok(issueRecordService.getIssueRecordsByUserEmail(authentication.getName()));
        }
        return ResponseEntity.ok(issueRecordService.getAllIssueRecords());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'LAB_ASSISTANT', 'STUDENT')")
    public ResponseEntity<IssueRecord> getIssueRecordById(@PathVariable Long id, Authentication authentication) {
        IssueRecord record = issueRecordService.getIssueRecordById(id);
        if (isStudentOnly(authentication) && (record.getUser() == null
                || !record.getUser().getEmail().equalsIgnoreCase(authentication.getName()))) {
            throw new AccessDeniedException("You can only view your own issue records");
        }
        return ResponseEntity.ok(record);
    }

    private boolean isStudentOnly(Authentication authentication) {
        if (authentication == null) return false;
        boolean hasStaffRole = authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()) || "ROLE_LAB_ASSISTANT".equals(a.getAuthority()));
        return !hasStaffRole;
    }
}
