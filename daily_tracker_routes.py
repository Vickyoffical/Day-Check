"""
Daily Tracker Flask integration template.

This module intentionally does not define a second Routine model/table.
Connect `load_scheduled_routines()` to the existing Routine Management query.
It expects a SQLAlchemy `db` object and a logged-in user identity.
"""
from datetime import date, datetime, time
from flask import Blueprint, current_app, jsonify, request
from flask_login import current_user, login_required
from sqlalchemy import UniqueConstraint, and_

daily_tracker_bp = Blueprint("daily_tracker", __name__)

# Add this model to your existing SQLAlchemy models module, then import/register it.
# `routine_id` references the existing routine primary key; no routine is duplicated.
def build_daily_status_model(db):
    class DailyActivityStatus(db.Model):
        __tablename__ = "daily_activity_status"
        id = db.Column(db.Integer, primary_key=True)
        user_id = db.Column(db.Integer, nullable=False, index=True)
        routine_id = db.Column(db.Integer, nullable=False, index=True)
        activity_date = db.Column(db.Date, nullable=False, index=True)
        status = db.Column(db.String(12), nullable=False, default="pending")
        completed_at = db.Column(db.DateTime, nullable=True)
        updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow,
                               onupdate=datetime.utcnow)
        __table_args__ = (
            UniqueConstraint("user_id", "routine_id", "activity_date",
                             name="uq_daily_status_user_routine_date"),
        )
    return DailyActivityStatus


def _user_id():
    # Adjust if your project uses a different authentication implementation.
    return int(current_user.id)


def _routine_provider():
    """
    Configure app.config["DAILY_TRACKER_ROUTINE_PROVIDER"] with a callable:
        provider(user_id: int, day: date) -> list[dict]
    Each dict must contain:
        routine_id, name, category, scheduled_time (HH:MM or None),
        description (optional), priority (Low/Medium/High)
    Return only routines scheduled/active on the requested date.
    """
    provider = current_app.config.get("DAILY_TRACKER_ROUTINE_PROVIDER")
    if not callable(provider):
        raise RuntimeError("Configure DAILY_TRACKER_ROUTINE_PROVIDER.")
    return provider(_user_id(), _parse_date(request.args.get("date")))


def _parse_date(raw):
    if not raw:
        return date.today()
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise ValueError("Date must use YYYY-MM-DD format.")


def _status_model():
    model = current_app.extensions.get("daily_activity_status_model")
    if model is None:
        raise RuntimeError("Register DailyActivityStatus in app extensions.")
    return model


@daily_tracker_bp.get("/daily-tracker")
@login_required
def daily_tracker():
    return current_app.jinja_env.get_or_select_template(
        "daily_tracker.html"
    ).render(username=getattr(current_user, "username", ""))


@daily_tracker_bp.get("/api/daily-tracker")
@login_required
def daily_tracker_api():
    try:
        day = _parse_date(request.args.get("date"))
        provider = current_app.config.get("DAILY_TRACKER_ROUTINE_PROVIDER")
        if not callable(provider):
            return jsonify(error="Routine provider is not configured."), 503
        routines = provider(_user_id(), day)
        Status = _status_model()
        ids = [int(r["routine_id"]) for r in routines]
        states = {}
        if ids:
            rows = Status.query.filter(
                Status.user_id == _user_id(),
                Status.activity_date == day,
                Status.routine_id.in_(ids)
            ).all()
            states = {row.routine_id: row for row in rows}

        now = datetime.now()
        activities = []
        for routine in routines:
            rid = int(routine["routine_id"])
            state = states.get(rid)
            status = state.status if state else "pending"
            scheduled = routine.get("scheduled_time")
            if isinstance(scheduled, time):
                scheduled = scheduled.strftime("%H:%M")
            elif scheduled:
                scheduled = str(scheduled)[:5]

            # Only past dates can be marked missed automatically.
            # Today is not auto-missed while the day is still in progress.
            if state is None and day < date.today():
                status = "missed"
            elif state is None and day == date.today() and scheduled:
                try:
                    if datetime.strptime(scheduled, "%H:%M").time() < now.time():
                        # Do not mark missed mid-day: missed is finalized after day-end.
                        status = "pending"
                except ValueError:
                    pass

            activities.append({
                "routine_id": rid,
                "name": routine.get("name", "Untitled routine"),
                "description": routine.get("description"),
                "category": routine.get("category") or "Other",
                "scheduled_time": scheduled,
                "priority": routine.get("priority") or "Medium",
                "status": status,
                "completed_at": state.completed_at.isoformat() if state and state.completed_at else None,
            })
        return jsonify(date=day.isoformat(), activities=activities)
    except ValueError as exc:
        return jsonify(error=str(exc)), 400
    except Exception:
        current_app.logger.exception("Daily Tracker load failed")
        return jsonify(error="Unable to load the daily schedule."), 500


@daily_tracker_bp.patch("/api/daily-tracker/<int:routine_id>/status")
@login_required
def daily_tracker_status_api(routine_id):
    payload = request.get_json(silent=True) or {}
    try:
        day = date.fromisoformat(payload.get("date", ""))
    except (TypeError, ValueError):
        return jsonify(error="A valid activity date is required."), 400
    status = payload.get("status")
    if status not in {"pending", "completed", "skipped"}:
        return jsonify(error="Status must be pending, completed, or skipped."), 400
    if day > date.today():
        return jsonify(error="Future activities cannot be updated."), 400

    provider = current_app.config.get("DAILY_TRACKER_ROUTINE_PROVIDER")
    if not callable(provider):
        return jsonify(error="Routine provider is not configured."), 503
    valid_ids = {int(r["routine_id"]) for r in provider(_user_id(), day)}
    if routine_id not in valid_ids:
        return jsonify(error="This routine is not scheduled for the selected date."), 404

    Status = _status_model()
    session = Status.query.session
    row = Status.query.filter_by(
        user_id=_user_id(), routine_id=routine_id, activity_date=day
    ).first()
    if row is None:
        row = Status(user_id=_user_id(), routine_id=routine_id, activity_date=day)
        session.add(row)
    row.status = status
    row.completed_at = datetime.now() if status == "completed" else None
    session.commit()
    return jsonify(message="Activity status saved.", status=status,
                   completed_at=row.completed_at.isoformat() if row.completed_at else None)
