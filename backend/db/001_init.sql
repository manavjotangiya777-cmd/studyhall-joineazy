BEGIN;
CREATE TABLE users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (trim(name) <> ''),
  email text NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND email <> ''),
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student','admin'))
);

CREATE TABLE student_groups (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (trim(name) <> ''),
  owner_id bigint NOT NULL REFERENCES users
);
CREATE TABLE memberships (
  student_id bigint PRIMARY KEY REFERENCES users,
  group_id bigint NOT NULL REFERENCES student_groups,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, student_id)
);
-- Insert the group and its owner's membership in one transaction.
ALTER TABLE student_groups ADD CONSTRAINT owner_is_member
  FOREIGN KEY (id, owner_id) REFERENCES memberships(group_id, student_id)
  DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE assignments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_id bigint NOT NULL REFERENCES users,
  title text NOT NULL CHECK (trim(title) <> ''),
  description text NOT NULL,
  due_at timestamptz NOT NULL,
  onedrive_url text NOT NULL CHECK (onedrive_url LIKE 'https://%'),
  audience text NOT NULL CHECK (audience IN ('all','groups')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE assignment_groups (
  assignment_id bigint REFERENCES assignments,
  group_id bigint REFERENCES student_groups,
  PRIMARY KEY (assignment_id, group_id)
);
CREATE INDEX targets_by_group ON assignment_groups(group_id, assignment_id);

CREATE TABLE confirmations (
  assignment_id bigint REFERENCES assignments,
  student_id bigint REFERENCES users,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (assignment_id, student_id)
);
CREATE INDEX confirmations_by_student ON confirmations(student_id, assignment_id);
COMMIT;
