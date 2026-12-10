import mysql.connector
import pandas as pd

def get_db_connection():
    return mysql.connector.connect(
        host="localhost",
        user="root",
        password="",
        database="day_check")

file = pd.read_excel("C:/Users/ADMIN/Downloads/Day_Check_Sample_Routine_Data.xlsx")
data = file.astype(object).where(pd.notna(file), None)
data = list(data.itertuples(index=False, name=None))

for i in data:
    print(i,end="\n")
    Routine = i[0]
    Description = i[1]
    Category = i[2]
    Schedule_Type = i[3]
    Start_Date = i[4]
    End_Date = i[5]
    Scheduled_Time = i[6]
    Priority = i[7]   
    user_id = 1 
    print(Routine,Description,Category,Schedule_Type,Start_Date,End_Date,Scheduled_Time,Priority,end="\n")
    conn= get_db_connection()
    crsr = conn.cursor()

    query = '''Insert into routines(user_id, routine_name, description, schedule_Type, category, start_date, end_date, priority) values(%s,%s,%s,%s,%s,%s,%s,%s)'''
    crsr.execute(query,(user_id,Routine,Description,Schedule_Type,Category,Start_Date,End_Date,Priority))
    conn.commit()
conn.close()