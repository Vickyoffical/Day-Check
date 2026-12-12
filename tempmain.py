from flask import Flask, render_template, request, redirect, url_for, flash, session
import mysql.connector
from datetime import date, datetime
import datetime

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

@app.route("/dashboard") 
def dashboard():
    username = session.get("username")
    user_id = session.get("user_id")         
    conn = None
    crsr = None
    select_every_day_task = []
    
    try:
        conn = get_db_connection()
        crsr = conn.cursor(dictionary=True)                
        
        query:str = '''Select routine_name, category, priority, schedule_Type, end_date from routines Where user_id = %s and schedule_Type = %s '''
        crsr.execute(query,(user_id,"Every_Day"))
        select_every_day_task = crsr.fetchall()
        # return render_template("dashboard.html",select_every_day_task = select_every_day_task) 
                    
    except Exception as ex:
        # flash(jsonify(ex),"Error")
        # return redirect(url_for("routine_management"))
        print("Dashboard Error:", ex)
        flash(str(ex), "Error")
    
    finally:       
        if crsr:
            crsr.close()

        if conn and conn.is_connected():
            conn.close()
    
    return render_template("dashboard.html", username = username, select_every_day_task = select_every_day_task) 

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
    try:
        conn = get_db_connection()
        crsr = conn.cursor(dictionary=True)
        user_id = session.get("user_id")         

        query = '''Select count(*) from routines Where schedule_Type="Every_Day"'''                
        crsr.execute(query)
        dbscheduled = crsr.fetchone()[0] 
        queryData =  '''Select routine_name, category, priority, schedule_Type, end_date from routines Where user_id = %s and schedule_Type = %s '''
        crsr.execute(queryData,(user_id,"Every_Day"))
        DatatoShow = crsr.fetchall()
        print(DatatoShow)
        dbcompleted = 2
        dbpending = int(dbscheduled) - int(dbcompleted)

        dbpending = dbscheduled - dbcompleted
        pr = (dbcompleted * 100 / dbscheduled) if dbscheduled > 0 else 0
        print("Scheduled",dbscheduled)
        print("Completed",dbcompleted)
        print("Pending",dbpending)

        
        datenow = datetime.datetime.now()
        today = datenow.strftime("%d-%B-%Y")
        return render_template("daily_tracker.html",date=today, scheduled=dbscheduled, completed=dbcompleted, pending=dbpending, percentage=round(pr, 2), routinesData= DatatoShow)
    except Exception as e:
        print(e)

@app.route("/records_reports")
def records_reports():
    username = session.get("username")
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