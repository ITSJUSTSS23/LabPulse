package com.lab.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public class UserRequest {

    @NotBlank(message = "Full name is required")
    private String name;

    @NotBlank(message = "Email address is required")
    @Email(message = "Please provide a valid email address")
    private String email;

    private String password;

    @NotBlank(message = "Role is required")
    @Pattern(regexp = "(?i)ADMIN|LAB_ASSISTANT|STUDENT", message = "Role must be ADMIN, LAB_ASSISTANT, or STUDENT")
    private String role;

    private String studentId;

    private String department;

    private String classDivision;

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getStudentId() { return studentId; }
    public void setStudentId(String studentId) { this.studentId = studentId; }
    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = department; }
    public String getClassDivision() { return classDivision; }
    public void setClassDivision(String classDivision) { this.classDivision = classDivision; }
}
