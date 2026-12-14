package com.lab.controller;

import com.lab.model.Equipment;
import com.lab.model.IssueRecord;
import com.lab.model.MaintenanceRecord;
import com.lab.repository.EquipmentRepository;
import com.lab.repository.IssueRecordRepository;
import com.lab.repository.MaintenanceRecordRepository;
import com.lab.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private final EquipmentRepository equipmentRepository;
    private final IssueRecordRepository issueRecordRepository;
    private final MaintenanceRecordRepository maintenanceRecordRepository;
    private final UserRepository userRepository;

    public DashboardController(EquipmentRepository equipmentRepository,
                               IssueRecordRepository issueRecordRepository,
                               MaintenanceRecordRepository maintenanceRecordRepository,
                               UserRepository userRepository) {
        this.equipmentRepository = equipmentRepository;
        this.issueRecordRepository = issueRecordRepository;
        this.maintenanceRecordRepository = maintenanceRecordRepository;
        this.userRepository = userRepository;
    }

    @GetMapping("/summary")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> getDashboardSummary(Authentication authentication) {
        boolean isStaff = authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()) || "ROLE_LAB_ASSISTANT".equals(a.getAuthority()));

        List<Equipment> allEquipment = equipmentRepository.findAll();
        List<IssueRecord> allIssues = issueRecordRepository.findAllByOrderByIssueIdDesc();
        List<MaintenanceRecord> allMaintenance = maintenanceRecordRepository.findAllByOrderByMaintenanceIdDesc();

        int totalUnits = allEquipment.stream()
                .mapToInt(e -> e.getQuantity() != null ? e.getQuantity() : 0)
                .sum();
        int availableUnits = allEquipment.stream()
                .filter(e -> "AVAILABLE".equalsIgnoreCase(e.getStatus()))
                .mapToInt(e -> e.getAvailableQuantity() != null ? e.getAvailableQuantity() : 0)
                .sum();
        int equipmentItemsCount = allEquipment.size();
        int equipmentInMaintenance = (int) allEquipment.stream()
                .filter(e -> "MAINTENANCE".equalsIgnoreCase(e.getStatus()))
                .count();
        int unitsInMaintenance = allEquipment.stream()
                .filter(e -> "MAINTENANCE".equalsIgnoreCase(e.getStatus()))
                .mapToInt(e -> e.getQuantity() != null ? e.getQuantity() : 0)
                .sum();

        List<IssueRecord> scopedIssues = isStaff
                ? allIssues
                : allIssues.stream()
                    .filter(i -> i.getUser() != null && authentication != null
                            && i.getUser().getEmail().equalsIgnoreCase(authentication.getName()))
                    .collect(Collectors.toList());

        LocalDate today = LocalDate.now();
        int activeIssueRecords = (int) scopedIssues.stream()
                .filter(i -> "ISSUED".equalsIgnoreCase(i.getStatus()))
                .count();
        int currentlyIssuedUnits = scopedIssues.stream()
                .filter(i -> "ISSUED".equalsIgnoreCase(i.getStatus()))
                .mapToInt(i -> i.getQuantity() != null ? i.getQuantity() : 0)
                .sum();
        int overdueIssues = (int) scopedIssues.stream()
                .filter(i -> "ISSUED".equalsIgnoreCase(i.getStatus())
                        && i.getDueDate() != null
                        && i.getDueDate().isBefore(today))
                .count();

        int pendingMaintenance = (int) allMaintenance.stream()
                .filter(m -> "IN_MAINTENANCE".equalsIgnoreCase(m.getStatus())
                        || "MAINTENANCE".equalsIgnoreCase(m.getStatus()))
                .count();

        double availabilityPercentage = totalUnits > 0
                ? Math.round((availableUnits * 1000.0) / totalUnits) / 10.0
                : 0.0;

        // Category breakdown
        Map<String, Map<String, Object>> categoryMap = new LinkedHashMap<>();
        for (Equipment eq : allEquipment) {
            String cat = eq.getCategory() != null ? eq.getCategory() : "Uncategorized";
            Map<String, Object> entry = categoryMap.computeIfAbsent(cat, k -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("category", k);
                m.put("totalUnits", 0);
                m.put("availableUnits", 0);
                m.put("itemCount", 0);
                return m;
            });
            entry.put("totalUnits", (int) entry.get("totalUnits") + (eq.getQuantity() != null ? eq.getQuantity() : 0));
            int avail = "AVAILABLE".equalsIgnoreCase(eq.getStatus()) && eq.getAvailableQuantity() != null
                    ? eq.getAvailableQuantity() : 0;
            entry.put("availableUnits", (int) entry.get("availableUnits") + avail);
            entry.put("itemCount", (int) entry.get("itemCount") + 1);
        }

        // Recent activities (issues/returns + maintenance for staff)
        List<Map<String, Object>> recentActivities = new ArrayList<>();
        for (IssueRecord issue : scopedIssues.stream().limit(8).collect(Collectors.toList())) {
            Map<String, Object> act = new LinkedHashMap<>();
            boolean returned = "RETURNED".equalsIgnoreCase(issue.getStatus());
            boolean overdue = !returned && issue.getDueDate() != null && issue.getDueDate().isBefore(today);
            act.put("type", returned ? "RETURN" : (overdue ? "OVERDUE" : "ISSUE"));
            act.put("title", (issue.getEquipment() != null ? issue.getEquipment().getEquipmentName() : "Equipment")
                    + " (x" + issue.getQuantity() + ")");
            act.put("subtitle", (returned ? "Returned by " : "Issued to ")
                    + (issue.getUser() != null ? issue.getUser().getName() : "User"));
            act.put("date", (returned && issue.getReturnDate() != null)
                    ? issue.getReturnDate().toString()
                    : (issue.getIssueDate() != null ? issue.getIssueDate().toString() : ""));
            act.put("status", overdue ? "OVERDUE" : issue.getStatus());
            recentActivities.add(act);
        }

        if (isStaff) {
            for (MaintenanceRecord maint : allMaintenance.stream().limit(6).collect(Collectors.toList())) {
                Map<String, Object> act = new LinkedHashMap<>();
                boolean completed = "COMPLETED".equalsIgnoreCase(maint.getStatus());
                act.put("type", completed ? "MAINT_DONE" : "MAINTENANCE");
                act.put("title", maint.getEquipment() != null ? maint.getEquipment().getEquipmentName() : "Equipment");
                act.put("subtitle", maint.getReason());
                act.put("date", maint.getMaintenanceDate() != null ? maint.getMaintenanceDate().toString() : "");
                act.put("status", maint.getStatus());
                recentActivities.add(act);
            }
        }

        recentActivities.sort((a, b) -> String.valueOf(b.get("date")).compareTo(String.valueOf(a.get("date"))));
        if (recentActivities.size() > 10) {
            recentActivities = recentActivities.subList(0, 10);
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalEquipmentUnits", totalUnits);
        summary.put("totalEquipmentItems", equipmentItemsCount);
        summary.put("availableEquipmentUnits", availableUnits);
        summary.put("currentlyIssuedUnits", currentlyIssuedUnits);
        summary.put("activeIssueRecords", activeIssueRecords);
        summary.put("overdueIssues", overdueIssues);
        summary.put("equipmentInMaintenance", equipmentInMaintenance);
        summary.put("unitsInMaintenance", unitsInMaintenance);
        summary.put("pendingMaintenance", pendingMaintenance);
        summary.put("availabilityPercentage", availabilityPercentage);
        summary.put("totalUsers", isStaff ? userRepository.count() : null);
        summary.put("categoryBreakdown", new ArrayList<>(categoryMap.values()));
        summary.put("recentActivities", recentActivities);

        return ResponseEntity.ok(summary);
    }
}
