package com.lab;

import com.lab.config.CustomUserDetailsService;
import com.lab.config.SecurityConfig;
import com.lab.controller.*;
import com.lab.exception.GlobalExceptionHandler;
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
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = {
        EquipmentController.class,
        IssueRecordController.class,
        MaintenanceRecordController.class,
        UserController.class,
        DashboardController.class
})
@Import({SecurityConfig.class, CustomUserDetailsService.class, GlobalExceptionHandler.class})
class SecurityAndApiIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private PasswordEncoder passwordEncoder;

    @MockBean private EquipmentService equipmentService;
    @MockBean private IssueRecordService issueRecordService;
    @MockBean private MaintenanceRecordService maintenanceRecordService;
    @MockBean private UserService userService;

    @MockBean private EquipmentRepository equipmentRepository;
    @MockBean private IssueRecordRepository issueRecordRepository;
    @MockBean private MaintenanceRecordRepository maintenanceRecordRepository;
    @MockBean private UserRepository userRepository;

    private record AuthSession(MockHttpSession session, Cookie xsrfCookie) {}

    private AuthSession loginAs(String email, String rawPassword, String role) throws Exception {
        User user = new User();
        user.setUserId(1L);
        user.setName(role + " User");
        user.setEmail(email);
        user.setRole(role);
        user.setPassword(passwordEncoder.encode(rawPassword));

        when(userRepository.findByEmailIgnoreCase(email)).thenReturn(Optional.of(user));
        when(userService.getUserByEmail(email)).thenReturn(user);

        MvcResult loginResult = mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + rawPassword + "\"}"))
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);
        assertNotNull(session);

        // Fetch CSRF cookie via GET request using the authenticated session
        MvcResult getRes = mockMvc.perform(get("/api/users/me").session(session))
                .andExpect(status().isOk())
                .andReturn();

        Cookie xsrfCookie = getRes.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(xsrfCookie, "XSRF-TOKEN cookie should be issued");
        return new AuthSession(session, xsrfCookie);
    }

    @Test
    void unauthenticatedRequestsToProtectedEndpointsReturn401() throws Exception {
        mockMvc.perform(get("/api/equipment"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").exists());

        mockMvc.perform(get("/api/dashboard/summary"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/users"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void loginWithValidBcryptCredentialsSucceedsAndInvalidFails() throws Exception {
        User admin = new User();
        admin.setUserId(1L);
        admin.setName("Admin User");
        admin.setEmail("admin@lab.com");
        admin.setRole("ADMIN");
        admin.setPassword(passwordEncoder.encode("correctPass123"));

        when(userRepository.findByEmailIgnoreCase("admin@lab.com")).thenReturn(Optional.of(admin));
        when(userService.getUserByEmail("admin@lab.com")).thenReturn(admin);

        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"admin@lab.com\",\"password\":\"correctPass123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("admin@lab.com"))
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.password").doesNotExist());

        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"admin@lab.com\",\"password\":\"wrongPassword\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void studentPermissionsAreProperlyRestricted() throws Exception {
        AuthSession auth = loginAs("student@lab.com", "studentPass1", "STUDENT");

        when(equipmentService.getAllEquipment()).thenReturn(List.of());
        mockMvc.perform(get("/api/equipment").session(auth.session()))
                .andExpect(status().isOk());

        // Student cannot create equipment, access maintenance, or list users
        mockMvc.perform(post("/api/equipment")
                        .session(auth.session())
                        .cookie(auth.xsrfCookie())
                        .header("X-XSRF-TOKEN", auth.xsrfCookie().getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"equipmentName\":\"Meter\",\"category\":\"Elec\",\"quantity\":2,\"status\":\"AVAILABLE\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/maintenance").session(auth.session()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/users").session(auth.session()))
                .andExpect(status().isForbidden());

        // Student cannot read another student's issue record
        User otherStudent = new User();
        otherStudent.setEmail("other@lab.com");
        IssueRecord otherRecord = new IssueRecord();
        otherRecord.setIssueId(99L);
        otherRecord.setUser(otherStudent);
        when(issueRecordService.getIssueRecordById(99L)).thenReturn(otherRecord);

        mockMvc.perform(get("/api/issues/99").session(auth.session()))
                .andExpect(status().isForbidden());
    }

    @Test
    void labAssistantCanManageInventoryAndIssuesButCannotManageUsers() throws Exception {
        AuthSession auth = loginAs("assistant@lab.com", "assistPass1", "LAB_ASSISTANT");

        Equipment saved = new Equipment();
        saved.setEquipmentId(1L);
        saved.setEquipmentName("Centrifuge");
        saved.setCategory("Biology");
        saved.setQuantity(3);
        saved.setAvailableQuantity(3);
        saved.setStatus("AVAILABLE");

        when(equipmentService.createEquipment(any())).thenReturn(saved);

        mockMvc.perform(post("/api/equipment")
                        .session(auth.session())
                        .cookie(auth.xsrfCookie())
                        .header("X-XSRF-TOKEN", auth.xsrfCookie().getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"equipmentName\":\"Centrifuge\",\"category\":\"Biology\",\"quantity\":3,\"status\":\"AVAILABLE\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.equipmentName").value("Centrifuge"));

        mockMvc.perform(get("/api/users").session(auth.session()))
                .andExpect(status().isOk());

        // Lab assistant cannot create/delete users
        mockMvc.perform(post("/api/users")
                        .session(auth.session())
                        .cookie(auth.xsrfCookie())
                        .header("X-XSRF-TOKEN", auth.xsrfCookie().getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"New\",\"email\":\"new@lab.com\",\"role\":\"STUDENT\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/users/2")
                        .session(auth.session())
                        .cookie(auth.xsrfCookie())
                        .header("X-XSRF-TOKEN", auth.xsrfCookie().getValue()))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminRequestsValidateInputsRequireCsrfAndReturnDashboardSummary() throws Exception {
        AuthSession auth = loginAs("admin@lab.com", "adminPass123", "ADMIN");

        // Missing CSRF token is rejected
        mockMvc.perform(post("/api/equipment")
                        .session(auth.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"equipmentName\":\"Scope\",\"category\":\"Physics\",\"quantity\":2,\"status\":\"AVAILABLE\"}"))
                .andExpect(status().isForbidden());

        // Invalid DTO triggers 400 with field errors
        mockMvc.perform(post("/api/equipment")
                        .session(auth.session())
                        .cookie(auth.xsrfCookie())
                        .header("X-XSRF-TOKEN", auth.xsrfCookie().getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"equipmentName\":\"\",\"category\":\"Physics\",\"quantity\":-1,\"status\":\"AVAILABLE\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").exists())
                .andExpect(jsonPath("$.errors.equipmentName").exists())
                .andExpect(jsonPath("$.errors.quantity").exists());

        // Dashboard summary returns aggregated real repository data
        Equipment eq = new Equipment();
        eq.setEquipmentId(1L);
        eq.setEquipmentName("Microscope");
        eq.setCategory("Optics");
        eq.setQuantity(10);
        eq.setAvailableQuantity(7);
        eq.setStatus("AVAILABLE");

        MaintenanceRecord maint = new MaintenanceRecord();
        maint.setMaintenanceId(1L);
        maint.setEquipment(eq);
        maint.setReason("Lens cleaning");
        maint.setMaintenanceDate(LocalDate.now());
        maint.setStatus("IN_MAINTENANCE");

        when(equipmentRepository.findAll()).thenReturn(List.of(eq));
        when(issueRecordRepository.findAllByOrderByIssueIdDesc()).thenReturn(List.of());
        when(maintenanceRecordRepository.findAllByOrderByMaintenanceIdDesc()).thenReturn(List.of(maint));
        when(userRepository.count()).thenReturn(4L);

        mockMvc.perform(get("/api/dashboard/summary").session(auth.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalEquipmentUnits").value(10))
                .andExpect(jsonPath("$.availableEquipmentUnits").value(7))
                .andExpect(jsonPath("$.availabilityPercentage").value(70.0))
                .andExpect(jsonPath("$.pendingMaintenance").value(1))
                .andExpect(jsonPath("$.totalUsers").value(4));
    }
}
