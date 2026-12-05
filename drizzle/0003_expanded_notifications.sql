DROP TRIGGER complaint_received;
--> statement-breakpoint
CREATE TRIGGER complaint_received AFTER INSERT ON complaints
WHEN NOT EXISTS (SELECT 1 FROM app_meta WHERE key='importing')
BEGIN
 INSERT INTO complaint_updates(complaint_id,status,note,created_at) VALUES (NEW.id,'Open','Your request has reached the MDP office.',NEW.created_at);
 INSERT INTO notifications(user_id,title,message,complaint_id,target,created_at)
 SELECT u.id,CASE WHEN NEW.priority='High' THEN 'New request · High priority' ELSE 'New participant request' END,
 (SELECT name FROM users WHERE id=NEW.user_id) || ': ' || NEW.title,
 NEW.id,'request:' || NEW.id,NEW.created_at FROM users u WHERE u.role='Officer';
END;
--> statement-breakpoint
DROP TRIGGER complaint_progress;
--> statement-breakpoint
CREATE TRIGGER complaint_progress AFTER UPDATE OF version ON complaints
WHEN NEW.version>OLD.version AND NOT EXISTS (SELECT 1 FROM app_meta WHERE key='importing')
BEGIN
 INSERT INTO complaint_updates(complaint_id,status,note,created_at) VALUES (NEW.id,NEW.status,NEW.status_note,NEW.updated_at);
 INSERT INTO notifications(user_id,title,message,complaint_id,target,created_at)
 SELECT NEW.user_id,CASE WHEN NEW.status='Resolved' THEN 'Your issue is resolved' ELSE 'The MDP office updated your request' END,
 NEW.status_note,NEW.id,'request:' || NEW.id,NEW.updated_at
 WHERE NEW.status<>OLD.status OR NEW.status_note<>OLD.status_note;
END;
