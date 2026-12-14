package com.lab.dto;

import jakarta.validation.constraints.Pattern;

public class CompleteMaintenanceRequest {

    @Pattern(regexp = "(?i)AVAILABLE|RETIRED|MAINTENANCE", message = "Equipment status must be AVAILABLE, RETIRED, or MAINTENANCE")
    private String equipmentStatus;

    public String getEquipmentStatus() { return equipmentStatus; }
    public void setEquipmentStatus(String equipmentStatus) { this.equipmentStatus = equipmentStatus; }
}
