-- Performance reports (kind 'performance') carry frame timings and device
-- details as JSON; the player is asked before one is sent.
ALTER TABLE error_reports ADD COLUMN metrics TEXT NOT NULL DEFAULT '';
