from flask import Flask, render_template, request,redirect, url_for, flash, session
import mysql.connector
from werkzeug.security import generate_password_hash, check_password_hash
from functools import wraps
from datetime import date

app = Flask(__name__)
app.secret_key = "my_secret_key"

def get_db_connection():
    return mysql.connector.connect(
        host="localhost",
        user="root",
        password="",
        database="day_check")

# def login_required(route_function):
#     pass
    
#     @wraps(route_function)
#     def wrapper(*args, **kwargs):

#         if "user_email" not in session:
#             flash("Please login first.", "Error")
#             return redirect(url_for("login"))
#         return route_function(*args, **kwargs)
#     return wrapper

@app.route("/")
def landing_page():
    return render_template("landing_page.html")

@app.route("/signup")
def signup():        
    return render_template("signup.html")

@app.route("/submitsignup", methods=["GET","POST"])
def submit_signup():

    conn = None
    crsr = None

    try:
        conn = get_db_connection()
        crsr = conn.cursor()
        
        username = request.form.get("username", "").strip()
        date_of_birth = request.form.get("date_of_birth", "").strip()
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")

        if not username or not date_of_birth or not email or not password:
            flash("Please fill in all required fields.", "Error")
            return redirect(url_for("signup"))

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
        
        # Check whether the email already exists
        crsr.execute(
            "SELECT Email FROM users WHERE Email = %s",
            (email,)
        )

        if crsr.fetchone():
            flash("This email is already registered.", "Error")
            return redirect(url_for("signup"))

        # Hash the password before saving it
        hashed_password = generate_password_hash(password)

        query = """
            INSERT INTO users (Username, DOB, Email, Password)
            VALUES (%s, %s, %s, %s)
        """

        crsr.execute(
            query,
            (username, date_of_birth, email, hashed_password)
        )

        conn.commit()

        flash("Registration successful. Please login.", "Success")
        return redirect(url_for("login"))

    except Exception as ex:
        print("Registration Error:", ex)

        if conn:
            conn.rollback()

        flash("Registration failed. Please check the details and try again.", "Error")
        return redirect(url_for("signup"))

    finally:
        if crsr:
            crsr.close()

        if conn and conn.is_connected():
            conn.close()

@app.route("/login")
def login():
    
    if "user_email" in session:
        return redirect(url_for("profile"))

    return render_template("login.html")

@app.route("/submitlogin", methods=["GET","POST"])
def submit_login():

    # conn = None
    # crsr = None
        
    try:
        email = request.form.get("email")
        password = request.form.get("password")

        if not email and not password:
            flash("Please enter your email and password.", "Error")
            return redirect(url_for("login"))
        
        conn = get_db_connection()
        crsr = conn.cursor(dictionary=True)
        
        query = '''SELECT Username, DOB, email, Password FROM users WHERE Email = %s'''
        crsr.execute(query,(email,))
        user = crsr.fetchone()
        
    #     if not user:
    #         print("Account Not Found. Please Signup first.","Error")
    #         return redirect(url_for("login"))
        
        db_password = user["Password"]


        if not db_password or not check_password_hash(db_password, password):
            password_valid = False
            flash("Incorrect email or password.", "Error")
            return redirect(url_for("login"))
        
    #     session.clear()
    #     session["user_email"] = user["Email"]
    #     session["username"] = user["Username"]

        flash("Login successful!", "Success")
        
        return redirect(url_for("dashboard"))  
    
    except Exception as ex:
        print("Login Error:", repr(ex))
        flash("An error occurred during login. Check the terminal for details.", "Error")
        return redirect(url_for("login"))
    
    finally:
        if crsr:
            crsr.close()

        if conn and conn.is_connected():
            conn.close()

    #Bhramstra
    # email = request.form.get("email")
    # password = request.form.get("password")

    # if not email and not password:
    #     flash("Please enter your email and password.", "Error")
    #     return redirect(url_for("login"))

    # if email and password:
    #     return redirect(url_for("dashboard"))
    # else:
    #     return "Please enter Email and Password"

@app.route("/dashboard") # @login_required
def dashboard():
    return render_template("dashboard.html", username = session.get("username","User")) 
    # conn = None
    # crsr = None

    # try:
        

    #     crsr.execute(
    #         """
    #         SELECT Username
    #         FROM users
    #         WHERE Email = %s
    #         """,
    #         (session["user_email"],)
    #     )

    #     user = crsr.fetchone()

    #     if not user:
    #         session.clear()
    #         flash("User account not found. Please login again.", "Error")
    #         return redirect(url_for("login"))

    #     return render_template(
    #         "dashboard.html",
    #         username=user["Username"],
    #         dashboard_data={}
    #     )

    # except Exception as ex:
    #     print("Dashboard Error:", repr(ex))
    #     flash("Unable to load dashboard.", "Error")
    #     return redirect(url_for("login"))

    # finally:
    #     if crsr:
    #         crsr.close()

    #     if conn and conn.is_connected():
    #         conn.close()

    # return render_template(
    #     "dashboard.html",
    #     username="Vkky",
    #     dashboard_data=dashboard_data
    # )
    
@app.route("/routine_management")
def routine_management():
    
    return render_template("routine_management.html")

@app.route("/profile") # @login_required
def profile():
    
    return render_template("profile.html",user="Vkky")
    # conn = None
    # crsr = None

    # try:
    #     conn = get_db_connection()
    #     crsr = conn.cursor(dictionary=True)

    #     crsr.execute(
    #         """
    #         SELECT Username, DOB, Email
    #         FROM users
    #         WHERE Email = %s
    #         """,
    #         (session["user_email"],)
    #     )

    #     user = crsr.fetchone()

    #     if not user:
    #         session.clear()
    #         flash("User account not found. Please login again.", "Error")
    #         return redirect(url_for("login"))

    #     return render_template(
    #         "profile.html",
    #         user=user
    #     )

    # except Exception as ex:
    #     print("Profile Error:", repr(ex))
    #     flash("Unable to load profile. Check the terminal for details.", "Error")
    #     return redirect(url_for("login"))

    # finally:
    #     if crsr:
    #         crsr.close()

    #     if conn and conn.is_connected():
    #         conn.close()
    
    # conn = None
    # crsr = None

    # try:
    #     conn = get_db_connection()
    #     crsr = conn.cursor(dictionary=True)

    #     # Temporarily load the first registered user
    #     crsr.execute("""
    #         SELECT Username, DOB, Email
    #         FROM users
    #         LIMIT 1
    #     """)

    #     user = crsr.fetchone()

    #     if not user:
    #         flash("No user registered yet. Please sign up first.", "Error")
    #         return redirect(url_for("signup"))

    #     return render_template("profile.html", user=user)

    # except Exception as ex:
    #     print("Profile Error:", repr(ex))
    #     flash("Unable to load profile.", "Error")
    #     return redirect(url_for("login"))

    # finally:
    #     if crsr:
    #         crsr.close()

    #     if conn and conn.is_connected():
    #         conn.close()
    

@app.route("/records_reports")
# @login_required
def records_reports():
    return render_template("records_reports.html")

@app.route("/logout")
def logout():
    session.clear()
    flash("You have successfully logged out.", "Success")
    return redirect(url_for("login"))

if __name__ == "__main__":
    app.run(debug=True)