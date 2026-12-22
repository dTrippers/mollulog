-- Apply only after every running deployment stops reading and writing timeline_content_forecast_students.
ALTER TABLE timeline_content_forecast_students RENAME TO zzz_timeline_content_forecast_students;
