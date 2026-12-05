CREATE TRIGGER complaint_received AFTER INSERT ON complaints
WHEN NOT EXISTS (SELECT 1 FROM app_meta WHERE key='importing')
BEGIN
 INSERT INTO complaint_updates(complaint_id,status,note,created_at)
 VALUES (NEW.id,'Open','Your complaint has reached the MDP office.',NEW.created_at);
 INSERT INTO notifications(user_id,title,message,complaint_id,created_at)
 SELECT u.id,CASE WHEN NEW.priority='High' THEN 'New complaint · High priority' ELSE 'New complaint' END,
  (SELECT name FROM users WHERE id=NEW.user_id) || ' · Room ' || (SELECT room FROM stays WHERE user_id=NEW.user_id) || ': ' || NEW.title,
  NEW.id,NEW.created_at FROM users u WHERE u.role='Officer';
END;
--> statement-breakpoint
CREATE TRIGGER complaint_progress AFTER UPDATE OF version ON complaints
WHEN NEW.version>OLD.version AND NOT EXISTS (SELECT 1 FROM app_meta WHERE key='importing')
BEGIN
 INSERT INTO complaint_updates(complaint_id,status,note,created_at)
 VALUES (NEW.id,NEW.status,NEW.status_note,NEW.updated_at);
 INSERT INTO notifications(user_id,title,message,complaint_id,created_at)
 SELECT NEW.user_id,CASE WHEN NEW.status='Resolved' THEN 'Your issue is resolved' ELSE 'Complaint update · ' || NEW.status END,
  NEW.status_note,NEW.id,NEW.updated_at WHERE NEW.status<>OLD.status;
END;
