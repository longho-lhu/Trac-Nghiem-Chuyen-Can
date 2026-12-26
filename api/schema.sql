-- Cấu trúc cơ sở dữ liệu MySQL cho Hệ Thống Kiểm Tra Trắc Nghiệm Chuyên Cần
-- Charset: utf8mb4 (hỗ trợ đầy đủ tiếng Việt & emoji)

CREATE TABLE IF NOT EXISTS `cai_dat` (
  `key_name` VARCHAR(64) NOT NULL,
  `value` TEXT NOT NULL,
  `mo_ta` VARCHAR(255) NOT NULL DEFAULT '',
  PRIMARY KEY (`key_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `giao_vien` (
  `msnv` VARCHAR(64) NOT NULL,
  `ho_ten` VARCHAR(150) NOT NULL DEFAULT '',
  `email` VARCHAR(150) NOT NULL DEFAULT '',
  `password_hash` VARCHAR(255) NOT NULL,
  `trang_thai` ENUM('ACTIVE', 'LOCKED') NOT NULL DEFAULT 'ACTIVE',
  `ngay_tao` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `cap_nhat_luc` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`msnv`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sinh_vien` (
  `mssv` VARCHAR(64) NOT NULL,
  `ho_ten` VARCHAR(150) NOT NULL DEFAULT '',
  `lop` VARCHAR(64) NOT NULL DEFAULT '',
  `password_hash` VARCHAR(255) NOT NULL,
  `trang_thai` ENUM('ACTIVE', 'LOCKED') NOT NULL DEFAULT 'ACTIVE',
  `ngay_tao` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `cap_nhat_luc` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`mssv`),
  INDEX `idx_sv_lop` (`lop`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bai_kiem_tra` (
  `id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NOT NULL,
  `pass` VARCHAR(100) NOT NULL,
  `duration_minutes` INT NULL DEFAULT NULL,
  `shuffle_questions` TINYINT(1) NULL DEFAULT NULL,
  `max_score` DECIMAL(6,2) NULL DEFAULT NULL,
  `trang_thai` ENUM('OPEN', 'CLOSED') NOT NULL DEFAULT 'CLOSED',
  `ngay_tao` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `cap_nhat_luc` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bai_pass` (`pass`),
  INDEX `idx_bai_status` (`trang_thai`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cau_hoi` (
  `quiz_id` VARCHAR(64) NOT NULL,
  `id` VARCHAR(64) NOT NULL,
  `thu_tu` INT NOT NULL DEFAULT 0,
  `question` TEXT NOT NULL,
  `opt_a` TEXT NOT NULL,
  `opt_b` TEXT NOT NULL,
  `opt_c` TEXT NOT NULL,
  `opt_d` TEXT NOT NULL,
  `dap_an_dung` CHAR(1) NOT NULL DEFAULT '',
  PRIMARY KEY (`quiz_id`, `id`),
  INDEX `idx_cau_hoi_order` (`quiz_id`, `thu_tu`),
  CONSTRAINT `fk_cau_hoi_quiz`
    FOREIGN KEY (`quiz_id`) REFERENCES `bai_kiem_tra` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bai_lam` (
  `submission_id` VARCHAR(128) NOT NULL,
  `quiz_id` VARCHAR(64) NOT NULL,
  `quiz_title` VARCHAR(255) NOT NULL DEFAULT '',
  `mssv` VARCHAR(64) NOT NULL,
  `ho_ten` VARCHAR(150) NOT NULL DEFAULT '',
  `started_at` VARCHAR(40) NOT NULL DEFAULT '',
  `submitted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `total_questions` INT NOT NULL DEFAULT 0,
  `answered_count` INT NOT NULL DEFAULT 0,
  `status` ENUM('pending', 'graded') NOT NULL DEFAULT 'pending',
  `score` DECIMAL(6,2) NULL DEFAULT NULL,
  `max_score` DECIMAL(6,2) NOT NULL DEFAULT 10.00,
  `teacher_note` TEXT NOT NULL,
  `graded_at` DATETIME NULL DEFAULT NULL,
  `graded_by` VARCHAR(64) NULL DEFAULT NULL,
  `answers_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`submission_id`),
  INDEX `idx_bl_quiz` (`quiz_id`),
  INDEX `idx_bl_mssv` (`mssv`),
  INDEX `idx_bl_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
  `token` VARCHAR(128) NOT NULL,
  `role` ENUM('student', 'teacher') NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `ho_ten` VARCHAR(150) NOT NULL DEFAULT '',
  `expires_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`token`),
  INDEX `idx_sess_exp` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `login_attempts` (
  `throttle_key` VARCHAR(128) NOT NULL,
  `fail_count` INT NOT NULL DEFAULT 0,
  `locked_until` DATETIME NOT NULL,
  PRIMARY KEY (`throttle_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
