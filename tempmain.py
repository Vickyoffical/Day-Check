from flask import Flask, render_template, request, redirect, url_for, flash, session, jsonify
import mysql.connector
<<<<<<< HEAD
from datetime import date, timedelta  
=======
from datetime import date, datetime
import datetime
>>>>>>> 5f3e981b60435e4c68cbfc0d42293833e8824d24

app:Flask = Flask(__name__)
app.secret_key = "my_secret_key"

def get_db_connection():
    return mysql.connector.connect(
        host="localhost",
        user="root",
        password="",
        database="day_check")

@app.route("/")
def landing_page():
    return render_template("landing_page.html")

@app.route("/signup")
def signup():
    return render_template("signup.html")

@app.route("/submitsignup",methods=["POST"])
def submit_signup():
    
    conn = None
    crsr = None
    
    try:
        conn = get_db_connection()
        crsr = conn.cursor()

        username:str = request.form.get("username")
        date_of_birth = request.form.get("date_of_birth")
        email:str = request.form.get("email")
        password:str = request.form.get("password")

        try:
            dob_date = date.fromisoformat(date_of_birth)
            today = date.today()
            minimum_age = 18
            
            try:
                cutoff_date = today.replace(year=today.year - minimum_age)
            except ValueError:
                cutoff_date = today.replace(year=today.year - minimum_age,day=28)

            if dob_date > cutoff_date:
                flash("You must be at least 18 years old to register.","Error")
                return redirect(url_for("signup"))

        except ValueError:
            flash("Please enter a valid date of birth.", "Error")
            return redirect(url_for("signup"))
        
        crsr.execute(
            "SELECT email FROM users WHERE email = %s",
            (email,)
        )

        if crsr.fetchone():
            flash("This email is already registered.", "Error")
            return redirect(url_for("signup"))

        query:str = '''Insert into users(username,dob,email,password) VALUES(%s,%s,%s,%s)'''
        crsr.execute(query,(username,date_of_birth,email,password))
        if crsr.rowcount > 0:
            conn.commit()
            conn.close()
            flash("Registration Successfull.","Success")
            return redirect(url_for("login"))
        else:            
            conn.close()
            flash("Registration wan not successfull.","Alert")
            return redirect(url_for("signup"))
    except Exception as ex:
        flash(jsonify(ex),"Error")
        return redirect(url_for("signup"))
    
    finally:
        if crsr:
            crsr.close()

        if conn and conn.is_connected():
            conn.close()

@app.route("/login")
def login():
    return render_template("login.html")

@app.route("/submitlogin",methods=["GET","POST"])
def submit_login():
    try:
        conn = get_db_connection()
        crsr = conn.cursor()
        
        email:str = request.form.get("email")
        password:str = request.form.get("password")

        query:str = '''Select * from users Where email = %s'''
        crsr.execute(query,(email,))
        data = crsr.fetchone()           
        if data:
            user_id = data[0]
            username:str = data[1]
            date_of_birth = data[2]
            email:str = data[3]
            dbpassword:str = data[4]
            conn.close()
            
            # print("Database Password : ",dbpassword)
            # print("Input Password : ",password)
            
            if dbpassword == password:   
                session["user_id"] = user_id 
                session["username"] = username
                session["email"] = email
                session["dob"] = date_of_birth
                # print("User_id : ",user_id)        
                flash("Login Successfull","Success")
                return redirect(url_for("dashboard", username = username))
            else:
                flash("Login unsuccessfull","Alert")
                return redirect(url_for("login"))    
        else:            
            conn.close()
            flash("Error in login","Error")
            return redirect(url_for("login"))
    except Exception as ex:
        return redirect(url_for("login"))
    

def get_weekly_progress(user_id):
    """Completion stats for the last 7 days (oldest first, today last)."""
    today = date.today()
    days = [today - timedelta(days=i) for i in range(6, -1, -1)]

    conn = None
    crsr = None
    routines = []
    done_by_day = {}

    try:
        conn = get_db_connection()
        crsr = conn.cursor(dictionary=True)

        crsr.execute('''
            SELECT start_date, end_date FROM routines
            WHERE user_id = %s AND schedule_Type = %s
        ''', (user_id, "Every_Day"))
        routines = crsr.fetchall()

        crsr.execute('''
            SELECT log_date, COUNT(*) AS done FROM routine_logs
            WHERE user_id = %s AND status = 'completed'
              AND log_date BETWEEN %s AND %s
            GROUP BY log_date
        ''', (user_id, days[0], days[-1]))
        done_by_day = {r["log_date"]: r["done"] for r in crsr.fetchall()}
    except Exception as ex:
        print("Weekly progress error:", ex)
    finally:
        if crsr:
            crsr.close()
        if conn and conn.is_connected():
            conn.close()

    weekly = []
    for d in days:
        scheduled = sum(
            1 for r in routines
            if (not r["start_date"] or r["start_date"] <= d)
            and (not r["end_date"] or r["end_date"] >= d)
        )
        completed = min(done_by_day.get(d, 0), scheduled) if scheduled else 0
        weekly.append({
            "label": d.strftime("%a"),
            "date": d.strftime("%d %b"),
            "scheduled": scheduled,
            "completed": completed,
            "percent": round(completed / scheduled * 100) if scheduled else 0,
            "is_today": d == today,
        })
    return weekly

@app.route("/dashboard") 
def dashboard():
    username = session.get("username")
    user_id = session.get("user_id")
    today = date.today()

    conn = None
    crsr = None
    tasks = []

    try:
        conn = get_db_connection()
        crsr = conn.cursor(dictionary=True)
        query = '''
            SELECT r.routine_id, r.routine_name, r.category, r.priority,
                   r.schedule_Type, r.start_date, r.end_date,
                   COALESCE(l.status, 'pending') AS status
            FROM routines r
            LEFT JOIN routine_logs l
                   ON l.routine_id = r.routine_id AND l.log_date = %s
            WHERE r.user_id = %s
              AND r.schedule_Type = %s
        '''
        crsr.execute(query, (today, user_id, "Every_Day"))
        rows = crsr.fetchall()

        # Keep only routines active today (empty dates count as open-ended)
        tasks = [
            r for r in rows
            if (not r["start_date"] or r["start_date"] <= today)
            and (not r["end_date"] or r["end_date"] >= today)
        ]
    except Exception as ex:
        print("Daily tracker error:", ex)
        flash(str(ex), "Error")
    finally:
        if crsr:
            crsr.close()
        if conn and conn.is_connected():
            conn.close()

    scheduled = len(tasks)
    completed = sum(1 for t in tasks if t["status"] == "completed")
    skipped = sum(1 for t in tasks if t["status"] == "skipped")
    priorities=sum(1 for t in tasks if t["priority"]=="high")
    pending = scheduled - completed - skipped
    percent = round(completed / scheduled * 100) if scheduled else 0
    weekly = get_weekly_progress(user_id)
    # print("WEEKLY:", weekly)

    return render_template(
        "dashboard.html",
        username=username,
        select_every_day_task=tasks,
        scheduled=scheduled, completed=completed,
        pending=pending, skipped=skipped, percent=percent,
        date_label="Today",
        date_sub=today.strftime("%A, %d %B %Y"),
        priorites=priorities,
        weekly=get_weekly_progress(user_id),
    )
    
    #return render_template("dashboard.html", username = username, select_every_day_task = select_every_day_task) 

@app.route("/routine_management")
def routine_management():
    user_id = session.get("user_id")
    
    conn = None
    crsr = None
    allroutines = []
    
    try:
        conn = get_db_connection()
        crsr = conn.cursor(dictionary=True)
        # query:str = '''Select * from routines Where user_id = %s '''
        query:str = '''Select * from routines Where user_id = %s order by routine_id DESC'''
        crsr.execute(query,(user_id,))
        allroutines = crsr.fetchall()
        # print("Routines:- ",allroutines)                        
    except Exception as ex:
        print("Routine management error.",ex)
        flash(str(ex),"Error")
        return redirect(url_for("routine_management",allroutines=allroutines))
    
    finally:
        if crsr:
            crsr.close()

        if conn and conn.is_connected():
            conn.close()
    
       
    return render_template("routine_management.html",user_id = user_id,routines=allroutines)

@app.route("/routine_management_add", methods=["POST"])
def routine_management_add():
    user_id = session.get("user_id")         
    conn = None
    crsr = None
    
    try:
        conn = get_db_connection()
        crsr = conn.cursor(dictionary=True)
        
        routine_name = request.form.get("routine_name")
        description = request.form.get("description")
        category = request.form.get("category")
        schedule_type = request.form.get("schedule_type")
        start_date = request.form.get("start_date")
        end_date = request.form.get("end_date")
        schedule_time = request.form.get("scheduled_time")
        priority = request.form.get("priority")
        
        
        query = '''Insert into routines(user_id, routine_name, description, schedule_Type, category, start_date, end_date, priority) values(%s,%s,%s,%s,%s,%s,%s,%s)'''
        crsr.execute(query,(user_id, routine_name, description, schedule_type, category, start_date, end_date, priority))
        # conn.commit()
        
        # query_select:str = '''Select routine_name, category, priority, schedule_Type, end_date from routines Where user_id = %s '''
        # crsr.execute(query_select,(user_id, ))
        # routines = crsr.fetchall()
        
        
        if crsr.rowcount > 0:
            conn.commit()            
            flash("Task Created Successfully.","Success")
            # return redirect(url_for("routine_management", routines = routines))
        else:
            conn.rollback()
            flash("Failed to create task.","Alert")
            # return redirect(url_for("routine_management"))
        
    
    except Exception as ex:
        # flash(jsonify(ex),"Error")
        # return redirect(url_for("routine_management"))
        if conn and conn.is_connected():
            conn.rollback()
            print("Add Routine Error:", ex)
            flash(str(ex), "Error")
    
    finally:
        # return redirect(url_for("dashboard"))    
        if crsr:
            crsr.close()

        if conn and conn.is_connected():
            conn.close()
            
            
    return redirect(url_for("routine_management"))

@app.route("/routine_management_edit")
def routine_management_edit():
    return render_template("routine_management.html")

@app.route("/routine_management_delete")
def routine_management_delete():
    return render_template("routine_management_delete")

@app.route("/daily_tracker")
def daily_tracker():
<<<<<<< HEAD
    username = session.get("username")
    user_id = session.get("user_id")
    today = date.today()

    conn = None
    crsr = None
    tasks = []

    try:
        conn = get_db_connection()
        crsr = conn.cursor(dictionary=True)
        query = '''
            SELECT r.routine_id, r.routine_name, r.category, r.priority,
                   r.schedule_Type, r.start_date, r.end_date,
                   COALESCE(l.status, 'pending') AS status
            FROM routines r
            LEFT JOIN routine_logs l
                   ON l.routine_id = r.routine_id AND l.log_date = %s
            WHERE r.user_id = %s
              AND r.schedule_Type = %s
        '''
        crsr.execute(query, (today, user_id, "Every_Day"))
        rows = crsr.fetchall()

        # Keep only routines active today (empty dates count as open-ended)
        tasks = [
            r for r in rows
            if (not r["start_date"] or r["start_date"] <= today)
            and (not r["end_date"] or r["end_date"] >= today)
        ]
    except Exception as ex:
        print("Daily tracker error:", ex)
        flash(str(ex), "Error")
    finally:
        if crsr:
            crsr.close()
        if conn and conn.is_connected():
            conn.close()

    scheduled = len(tasks)
    completed = sum(1 for t in tasks if t["status"] == "completed")
    skipped = sum(1 for t in tasks if t["status"] == "skipped")
    priorities=sum(1 for t in tasks if t["priority"]=="high")
    pending = scheduled - completed - skipped
    percent = round(completed / scheduled * 100) if scheduled else 0

    return render_template(
        "daily_tracker.html",
        username=username,
        select_every_day_task=tasks,
        scheduled=scheduled, completed=completed,
        pending=pending, skipped=skipped, percent=percent,
        date_label="Today",
        date_sub=today.strftime("%A, %d %B %Y"),
        priorites=priorities
    )


@app.route("/toggle_routine", methods=["POST"])
def toggle_routine():
    user_id = session.get("user_id")
    if not user_id:
        return jsonify(success=False, error="Not logged in"), 401

    data = request.get_json(silent=True) or {}
    routine_id = data.get("routine_id")
    completed = bool(data.get("completed"))
    today = date.today()

    conn = None
    crsr = None
=======
>>>>>>> 5f3e981b60435e4c68cbfc0d42293833e8824d24
    try:
        conn = get_db_connection()
        crsr = conn.cursor()

<<<<<<< HEAD
        crsr.execute("SELECT 1 FROM routines WHERE routine_id = %s AND user_id = %s",
                     (routine_id, user_id))
        if not crsr.fetchone():
            return jsonify(success=False, error="Routine not found"), 404

        if completed:
            crsr.execute('''
                INSERT INTO routine_logs (routine_id, user_id, log_date, status)
                VALUES (%s, %s, %s, 'completed')
                ON DUPLICATE KEY UPDATE status = 'completed'
            ''', (routine_id, user_id, today))
        else:
            crsr.execute("DELETE FROM routine_logs WHERE routine_id = %s AND log_date = %s",
                         (routine_id, today))
        conn.commit()
        return jsonify(success=True)
    except Exception as ex:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify(success=False, error=str(ex)), 500
    finally:
        if crsr:
            crsr.close()
        if conn and conn.is_connected():
            conn.close()
=======
        query = '''Select count(*) from routines Where schedule_Type="Every_Day"'''
        crsr.execute(query)
        dbscheduled = crsr.fetchone()[0] 
        dbcompleted = 2
        dbpending = int(dbscheduled) - int(dbcompleted)

        dbpending = dbscheduled - dbcompleted
        pr = (dbcompleted * 100 / dbscheduled) if dbscheduled > 0 else 0
        print("Scheduled",dbscheduled)
        print("Completed",dbcompleted)
        print("Pending",dbpending)

        
        datenow = datetime.datetime.now()
        today = datenow.strftime("%d-%B-%Y")
        return render_template("daily_tracker.html",date=today, scheduled=dbscheduled, completed=dbcompleted, pending=dbpending, percentage=round(pr, 2))
    except Exception as e:
        print(e)
>>>>>>> 5f3e981b60435e4c68cbfc0d42293833e8824d24

@app.route("/records_reports")
def records_reports():
    username = session.get("username")
    user_id = session.get("user_id")
    today = date.today()

    # conn = None
    # crsr = None
    # tasks = []

    # try:
    #     conn = get_db_connection()
    #     crsr = conn.cursor(dictionary=True)
    #     query = '''
    #         SELECT r.routine_id, r.routine_name, r.category, r.priority,
    #                r.schedule_Type, r.start_date, r.end_date,
    #                l.log_date,
    #                COALESCE(l.status, 'pending') AS status
    #         FROM routines r
    #         LEFT JOIN routine_logs l ON l.routine_id = r.routine_id
    #         WHERE r.user_id = %s
    #         ORDER BY l.log_date DESC, r.routine_name
    #     '''
    #     crsr.execute(query, (user_id))   # note the trailing comma
    #     tasks = crsr.fetchall()
    # except Exception as ex:
    #     print("Records error:", ex)
    #     flash(str(ex), "error")
    # finally:
    #     if crsr:
    #         crsr.close()
    #     if conn and conn.is_connected():
    #         conn.close()

    # scheduled = len(tasks)
    # completed = sum(1 for t in tasks if t["status"] == "completed")
    # skipped = sum(1 for t in tasks if t["status"] == "skipped")
    # priorities = sum(1 for t in tasks if t["priority"] == "high")
    # pending = scheduled - completed - skipped
    # percent = round(completed / scheduled * 100) if scheduled else 0
    # weekly = get_weekly_progress(user_id)

    # return render_template(
    #     "records_reports.html",
    #     username=username,
    #     select_every_day_task=tasks,
    #     scheduled=scheduled, completed=completed,
    #     pending=pending, skipped=skipped, percent=percent,
    #     date_label="All time",
    #     date_sub=today.strftime("%A, %d %B %Y"),
    #     priorites=priorities,
    #     weekly=weekly,
    # )
    return render_template("records_reports.html", username = username)

@app.route("/settings")
def settings():
    username = session.get("username")
    return render_template("settings.html", username = username)

@app.route("/profile") 
def profile():
    username = session.get("username")
    email = session.get("email")
    dob = session.get("dob")
        
    return render_template("profile.html", username = username, email = email, dob = dob)

if __name__ == "__main__":
    app.run(debug=True)