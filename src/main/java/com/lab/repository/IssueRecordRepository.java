package com.lab.repository;

import com.lab.model.IssueRecord;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface IssueRecordRepository extends JpaRepository<IssueRecord, Long> {

    @Override
    @EntityGraph(attributePaths = {"user", "equipment"})
    List<IssueRecord> findAll();

    @EntityGraph(attributePaths = {"user", "equipment"})
    List<IssueRecord> findAllByOrderByIssueIdDesc();

    @EntityGraph(attributePaths = {"user", "equipment"})
    List<IssueRecord> findByUser_UserIdOrderByIssueIdDesc(Long userId);

    @Override
    @EntityGraph(attributePaths = {"user", "equipment"})
    Optional<IssueRecord> findById(Long id);

    boolean existsByUser_UserIdAndStatus(Long userId, String status);

    boolean existsByEquipment_EquipmentIdAndStatus(Long equipmentId, String status);
}
