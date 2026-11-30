-- A level may weigh correctness and process differently (Level 3: 10 / 70 instead of 30 / 50);
-- the game sends each result's maxima (MissionScore.to_dict: correctness_max, process_max).
-- Older results keep 30 / 50. Time is always out of 20, so the two maxima add up to 80.

ALTER TABLE game_attempts
  ADD COLUMN correctness_max int NOT NULL DEFAULT 30,
  ADD COLUMN process_max     int NOT NULL DEFAULT 50;

ALTER TABLE game_attempts DROP CONSTRAINT IF EXISTS game_attempts_correctness_check;
ALTER TABLE game_attempts DROP CONSTRAINT IF EXISTS game_attempts_process_check;

ALTER TABLE game_attempts
  ADD CONSTRAINT game_attempts_maxima_check CHECK (correctness_max >= 0 AND process_max >= 0 AND correctness_max + process_max = 80),
  ADD CONSTRAINT game_attempts_correctness_check CHECK (correctness BETWEEN 0 AND correctness_max),
  ADD CONSTRAINT game_attempts_process_check CHECK (process BETWEEN 0 AND process_max);
