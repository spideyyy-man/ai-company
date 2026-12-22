ALTER TABLE projects ADD COLUMN company_owner TEXT REFERENCES palace_worlds(id);

UPDATE projects
SET company_owner = (SELECT world_id FROM palace_world_projects WHERE project_id = projects.id)
WHERE id IN (SELECT project_id FROM palace_world_projects);

-- Detached projects can be recovered where their retained company records agree.
WITH project_history AS (
    SELECT project_id, world_id FROM palace_work
    UNION
    SELECT project_id, world_id FROM company_areas
), known_owner AS (
    SELECT project_id, MIN(world_id) AS world_id
    FROM project_history
    GROUP BY project_id
    HAVING COUNT(*) = 1
)
UPDATE projects
SET company_owner = (SELECT world_id FROM known_owner WHERE project_id = projects.id)
WHERE company_owner IS NULL AND id IN (SELECT project_id FROM known_owner);

CREATE INDEX company_owned_projects ON projects(company_owner);

CREATE TRIGGER palace_project_reject_cross_company_link
BEFORE INSERT ON palace_world_projects
WHEN EXISTS (
    SELECT 1 FROM projects
    WHERE id = NEW.project_id AND company_owner IS NOT NULL AND company_owner <> NEW.world_id
)
BEGIN
    SELECT RAISE(ABORT, 'Project belongs to another company.');
END;

CREATE TRIGGER palace_project_record_owner
AFTER INSERT ON palace_world_projects
BEGIN
    UPDATE projects SET company_owner = NEW.world_id
    WHERE id = NEW.project_id AND company_owner IS NULL;
END;
