CREATE TABLE IF NOT EXISTS post_image_checks (
  post_id int NOT NULL PRIMARY KEY,
  status varchar(16) NOT NULL,
  checked_at datetime NOT NULL,
  next_check_at datetime NULL,
  KEY post_image_checks_due (next_check_at)
);
