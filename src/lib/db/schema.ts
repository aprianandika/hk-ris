// Skema MySQL/MariaDB HK-RIS. Migrasi berurutan dicatat di schema_migrations dan dijalankan
// otomatis saat server start (lihat setup.ts). Pola sama dengan JTW Karir Kantor.

const T = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

export const MIGRATIONS: ReadonlyArray<{ version: number; statements: string[] }> = [
  {
    version: 1,
    statements: [
      `CREATE TABLE users (
  id INT NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  title VARCHAR(120) NOT NULL,
  role VARCHAR(16) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  must_change_password TINYINT NOT NULL DEFAULT 1,
  active TINYINT NOT NULL DEFAULT 1,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  password_changed_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username)
) ${T}`,
      `CREATE TABLE sessions (
  token_hash CHAR(64) NOT NULL,
  user_id INT NOT NULL,
  created_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  PRIMARY KEY (token_hash),
  KEY ix_sessions_user (user_id),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ${T}`,
      `CREATE TABLE shifts (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(40) NOT NULL,
  start_time CHAR(5) NOT NULL,
  end_time CHAR(5) NOT NULL,
  tolerance_min INT NOT NULL DEFAULT 10,
  active TINYINT NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_shifts_name (name)
) ${T}`,
      `CREATE TABLE employees (
  id INT NOT NULL AUTO_INCREMENT,
  user_id INT NULL,
  nik VARCHAR(32) NOT NULL,
  name VARCHAR(120) NOT NULL,
  position VARCHAR(80) NOT NULL,
  phone VARCHAR(32) NULL,
  join_date DATE NOT NULL,
  default_shift_id INT NULL,
  off_day TINYINT NULL,
  active TINYINT NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_employees_nik (nik),
  UNIQUE KEY uq_employees_user (user_id),
  CONSTRAINT fk_employees_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_employees_shift FOREIGN KEY (default_shift_id) REFERENCES shifts (id) ON DELETE SET NULL
) ${T}`,
      // Pengecualian jadwal per tanggal; shift_id NULL = libur pada tanggal itu.
      `CREATE TABLE schedules (
  employee_id INT NOT NULL,
  work_date DATE NOT NULL,
  shift_id INT NULL,
  PRIMARY KEY (employee_id, work_date),
  CONSTRAINT fk_schedules_employee FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE CASCADE,
  CONSTRAINT fk_schedules_shift FOREIGN KEY (shift_id) REFERENCES shifts (id) ON DELETE CASCADE
) ${T}`,
      // Foto selfie di database (bukan disk): hosting Node seperti Hostinger mengganti folder
      // aplikasi saat deploy ulang. Dihapus otomatis setelah masa simpan (lihat foto.ts).
      `CREATE TABLE photos (
  id CHAR(32) NOT NULL,
  employee_id INT NOT NULL,
  data MEDIUMBLOB NOT NULL,
  bytes INT NOT NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY ix_photos_created (created_at),
  CONSTRAINT fk_photos_employee FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE CASCADE
) ${T}`,
      `CREATE TABLE attendance (
  id INT NOT NULL AUTO_INCREMENT,
  employee_id INT NOT NULL,
  work_date DATE NOT NULL,
  shift_id INT NULL,
  shift_name VARCHAR(40) NULL,
  shift_start CHAR(5) NULL,
  shift_end CHAR(5) NULL,
  shift_tolerance INT NULL,
  in_at DATETIME NULL,
  in_lat_e6 INT NULL,
  in_lng_e6 INT NULL,
  in_acc_m INT NULL,
  in_dist_m INT NULL,
  in_photo CHAR(32) NULL,
  out_at DATETIME NULL,
  out_lat_e6 INT NULL,
  out_lng_e6 INT NULL,
  out_acc_m INT NULL,
  out_dist_m INT NULL,
  out_photo CHAR(32) NULL,
  in_status VARCHAR(12) NULL,
  out_status VARCHAR(12) NULL,
  late_min INT NOT NULL DEFAULT 0,
  early_min INT NOT NULL DEFAULT 0,
  source VARCHAR(8) NOT NULL DEFAULT 'app',
  corrected_by INT NULL,
  corrected_reason VARCHAR(255) NULL,
  corrected_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_attendance_day (employee_id, work_date),
  KEY ix_attendance_date (work_date),
  CONSTRAINT fk_attendance_employee FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_in_photo FOREIGN KEY (in_photo) REFERENCES photos (id) ON DELETE SET NULL,
  CONSTRAINT fk_attendance_out_photo FOREIGN KEY (out_photo) REFERENCES photos (id) ON DELETE SET NULL
) ${T}`,
      `CREATE TABLE leaves (
  id INT NOT NULL AUTO_INCREMENT,
  employee_id INT NOT NULL,
  leave_date DATE NOT NULL,
  kind VARCHAR(8) NOT NULL,
  note VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_leaves_day (employee_id, leave_date),
  CONSTRAINT fk_leaves_employee FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE CASCADE
) ${T}`,
      `CREATE TABLE settings (
  k VARCHAR(40) NOT NULL,
  v VARCHAR(500) NOT NULL,
  PRIMARY KEY (k)
) ${T}`,
      `CREATE TABLE consents (
  user_id INT NOT NULL,
  version INT NOT NULL,
  agreed_at DATETIME NOT NULL,
  PRIMARY KEY (user_id, version),
  CONSTRAINT fk_consents_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ${T}`,
      `CREATE TABLE audit_log (
  id INT NOT NULL AUTO_INCREMENT,
  user_id INT NULL,
  action VARCHAR(40) NOT NULL,
  target VARCHAR(120) NOT NULL,
  detail VARCHAR(255) NULL,
  at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY ix_audit_at (at)
) ${T}`,
    ],
  },
  {
    // Login pindah dari NIK/username ke email @hutankertas.id (lihat LOGIN_DOMAIN di types.ts).
    version: 2,
    statements: ["UPDATE users SET username = CONCAT(username, '@hutankertas.id') WHERE username NOT LIKE '%@%'"],
  },
  {
    // Foto profil (opsional). Terpisah dari photos supaya tidak ikut terhapus masa simpan selfie.
    version: 3,
    statements: [
      `CREATE TABLE avatars (
  employee_id INT NOT NULL,
  id CHAR(32) NOT NULL,
  data MEDIUMBLOB NOT NULL,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (employee_id),
  UNIQUE KEY uq_avatars_id (id),
  CONSTRAINT fk_avatars_employee FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE CASCADE
) ${T}`,
    ],
  },
];
