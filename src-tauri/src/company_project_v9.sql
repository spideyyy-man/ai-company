-- Keep project identities and company-specific areas while allowing shared links.
DROP TRIGGER palace_project_reject_cross_company_link;
DROP TRIGGER palace_project_record_owner;
DROP TRIGGER company_department_owned;
DROP TRIGGER palace_hold_on_unlink;
CREATE TABLE palace_world_projects_v9 (
    world_id TEXT NOT NULL REFERENCES palace_worlds(id),
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    PRIMARY KEY(world_id, project_id)
);
INSERT INTO palace_world_projects_v9 SELECT world_id,project_id FROM palace_world_projects;
CREATE TABLE company_areas_v9 (
    world_id TEXT NOT NULL, project_id TEXT NOT NULL,
    department_id TEXT NOT NULL, mandate TEXT NOT NULL CHECK(length(mandate) BETWEEN 1 AND 1200),
    skill TEXT NOT NULL CHECK(length(skill)<=100), revision INTEGER NOT NULL,
    PRIMARY KEY(world_id,project_id),
    FOREIGN KEY(world_id,project_id) REFERENCES palace_world_projects_v9(world_id,project_id) ON DELETE CASCADE,
    FOREIGN KEY(world_id,department_id) REFERENCES palace_departments(world_id,id)
);
INSERT INTO company_areas_v9 SELECT * FROM company_areas;
DROP TABLE company_areas;
DROP TABLE palace_world_projects;
ALTER TABLE palace_world_projects_v9 RENAME TO palace_world_projects;
ALTER TABLE company_areas_v9 RENAME TO company_areas;
CREATE INDEX idx_palace_projects_world ON palace_world_projects(world_id);
CREATE TRIGGER company_department_owned BEFORE UPDATE OF archived ON palace_departments WHEN NEW.archived=1 AND EXISTS(SELECT 1 FROM company_areas WHERE world_id=NEW.world_id AND department_id=NEW.id) BEGIN SELECT RAISE(ABORT,'Transfer work areas before archiving this department'); END;
CREATE TRIGGER palace_hold_on_unlink AFTER DELETE ON palace_world_projects BEGIN
    UPDATE palace_work SET state='held',revision=revision+1,reason='Project removed from world.'
    WHERE world_id=OLD.world_id AND project_id=OLD.project_id AND state IN ('ready','review');
END;
