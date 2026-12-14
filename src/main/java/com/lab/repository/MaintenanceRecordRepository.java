package com.lab.repository;

import com.lab.model.MaintenanceRecord;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MaintenanceRecordRepository extends JpaRepository<MaintenanceRecord, Long> {

    @Override
    @EntityGraph(attributePaths = {"equipment"})
    List<MaintenanceRecord> findAll();

    @EntityGraph(attributePaths = {"equipment"})
    List<MaintenanceRecord> findAllByOrderByMaintenanceIdDesc();

    @Override
    @EntityGraph(attributePaths = {"equipment"})
    Optional<MaintenanceRecord> findById(Long id);

    boolean existsByEquipment_EquipmentIdAndStatus(Long equipmentId, String status);
}
