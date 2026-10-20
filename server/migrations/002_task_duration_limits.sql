-- Tasks now require a planned duration between one minute and 24 hours.
-- Normalize older records to the new bounds before adding the constraints.
UPDATE tasks
   SET estimated_minutes = LEAST(GREATEST(COALESCE(estimated_minutes, 1), 1), 1440),
       actual_minutes = CASE
         WHEN actual_minutes IS NULL THEN NULL
         ELSE LEAST(GREATEST(actual_minutes, 0), 1440)
       END;

ALTER TABLE tasks
  ALTER COLUMN estimated_minutes SET NOT NULL,
  ADD CONSTRAINT tasks_estimated_minutes_range CHECK (estimated_minutes BETWEEN 1 AND 1440),
  ADD CONSTRAINT tasks_actual_minutes_range CHECK (actual_minutes IS NULL OR actual_minutes BETWEEN 0 AND 1440);
