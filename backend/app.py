import os
from flask import Flask, redirect, request, jsonify, send_from_directory, abort
import database
from casclient import CASClient
from dotenv import load_dotenv

load_dotenv()
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from psycopg2.extras import Json

app = Flask(__name__, template_folder="../frontend", static_folder="../frontend/dist")
app.secret_key = os.environ.get("APP_SECRET_KEY")
_cas = CASClient()

FLASK_ENV = os.environ.get("FLASK_ENV", "development")

NOTE_MAX_LENGTH = 300
FRONTEND_URL = "" if FLASK_ENV == "production" else "http://localhost:5173"

# FOR TESTING -- change to False if you don't want emails sent
app.EMAILS_ON = os.environ.get("EMAILS_ON", "False").lower() == "true"


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_react_app(path):
    if path.startswith("api/"):
        return abort(404)

    if path != "" and os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    else:
        return send_from_directory(app.static_folder, "index.html")


@app.route("/api/isloggedin", methods=["GET"])
def isloggedin():
    return jsonify(
        {"is_logged_in": _cas.is_logged_in(), "user_info": _cas.getUserInfo()}
    )


@app.route("/api/login", methods=["GET"])
def login():
    """
    Log users into TigerLift

    Parameters:
        None

    Returns:
        Redirects users to the AllRides page upon logging in
    """
    user_info = (
        _cas.authenticate()
    )  # This will redirect to CAS login page if not logged in
    # create the user's profile row, or refresh their name and email
    database.upsert_user(
        user_info["netid"], user_info["displayname"], user_info["mail"]
    )
    # The landing page sends a same-site path so a search survives login.
    next_path = request.args.get("next", "/allrides")
    if not next_path.startswith("/") or next_path.startswith("//"):
        next_path = "/allrides"
    return redirect(f"{FRONTEND_URL}{next_path}")


@app.route("/api/logout", methods=["GET"])
def logout():
    """
    Log users out of TigerLift.

    Parameters:
        None

    Returns:
        Redirects users to our login page.
    """
    _cas.logout()
    return redirect("/")


def profile_response(user_info):
    """
    The signed-in user's profile plus their completed-ride count. Creates the
    profile row if they're still on a session from before profiles existed.
    """
    netid = user_info["netid"]
    profile = database.get_user(netid)
    if profile is None:
        database.upsert_user(netid, user_info["displayname"], user_info["mail"])
        profile = database.get_user(netid)
    if profile is None:
        return None
    profile["rides_completed"] = database.count_rides_completed(netid)
    return profile


def parse_class_year(value):
    """
    Parses a class year like "2028". Returns (year, error); an empty value
    clears the year.
    """
    if value in (None, ""):
        return None, None
    text = str(value).strip()
    if not text.isdigit() or len(text) != 4:
        return None, "Enter your class year as four digits, like 2028."
    year = int(text)
    this_year = datetime.now(timezone.utc).year
    if not this_year - 10 <= year <= this_year + 8:
        return None, f"Enter a class year between {this_year - 10} and {this_year + 8}."
    return year, None


@app.route("/api/profile", methods=["GET"])
def get_profile():
    """
    Returns the signed-in user's profile.

    Returns:
        JSON: netid, display_name, email, phone_number, class_year and
              rides_completed
        500: if the profile can't be loaded
    """
    user_info = _cas.authenticate()
    profile = profile_response(user_info)
    if profile is None:
        return jsonify({"success": False, "message": "Couldn't load your profile."}), 500
    return jsonify(profile)


@app.route("/api/profile", methods=["POST"])
def update_profile():
    """
    Updates the signed-in user's phone number and class year. Name and email
    come from CAS and can't be changed here.

    Parameters:
        phone_number: a US phone number, or "" to clear it
        class_year: a four-digit year like 2028, or "" to clear it

    Returns:
        JSON: a success message and the updated profile
        400: if the phone number or class year is invalid
    """
    user_info = _cas.authenticate()
    data = request.get_json() or {}

    raw_phone = (data.get("phone_number") or "").strip()
    phone_number = None
    if raw_phone:
        phone_number = normalize_phone_number(raw_phone)
        if not phone_number:
            return (
                jsonify(
                    {"success": False, "message": "Please enter a valid 10-digit phone number."}
                ),
                400,
            )

    class_year, year_error = parse_class_year(data.get("class_year"))
    if year_error:
        return jsonify({"success": False, "message": year_error}), 400

    # make sure the row exists (e.g. a session from before profiles existed)
    if profile_response(user_info) is None or not database.update_user_profile(
        user_info["netid"], phone_number, class_year
    ):
        return (
            jsonify({"success": False, "message": "Couldn't save your profile."}),
            400,
        )

    return jsonify(
        {
            "success": True,
            "message": "Profile saved!",
            "profile": profile_response(user_info),
        }
    )


@app.route("/api/dashboard", methods=["GET"])
def api_dashboard():
    """
    Retrieve all rideshares.

    Parameters:
        None

    Returns:
        JSON: user information provided by CAS, all upcoming rideshares
              (including full ones), sorted by upcoming date, and a mapping
              of the user's ride request statuses
    """

    user_info = _cas.authenticate()
    rides = database.get_all_rides()
    ridereqs = database.get_all_my_ride_requests(user_info["netid"])
    current_time = datetime.now(timezone.utc)
    current_time = current_time.replace(tzinfo=None)

    # Create the mapping for rides array
    updated_rides = []
    for ride in rides:
        updated_ride = {
            "id": ride[0],
            "admin_netid": ride[1],
            "admin_name": ride[2],
            "admin_email": ride[3],
            "max_capacity": ride[4],
            "origin": ride[5],
            "destination": ride[6],
            "arrival_time": ride[7],
            "creation_time": ride[8],
            "updated_at": ride[9],
            "current_riders": ride[10],
            "note": ride[11],
            "departure_start": ride[12],
            "departure_end": ride[13],
        }

        # full rides are included too; Home shows them with a "Full" button
        if updated_ride["arrival_time"] > current_time:
            updated_rides.append(updated_ride)

    updated_rides.sort(key=lambda ride: ride["arrival_time"])

    ridereqs_map = {}
    for ridereq in ridereqs:
        ridereqs_map[ridereq[1]] = ridereq[2]

    return jsonify(
        {"user_info": user_info, "rides": updated_rides, "ridereqs": ridereqs_map}
    )


@app.route("/api/myrides", methods=["GET"])
def get_my_rides():
    """
    Retrieve all rideshares associated with a specific user.

    Parameters:
        None

    Returns:
        JSON: user information provided by CAS, mappings of a user's
              upcoming and past posted rides, and mappings of a user's
              upcoming and past rideshares.
    """
    user_info = _cas.authenticate()
    myrides = database.get_users_rides(user_info["netid"])
    myreqrides = database.get_users_requested_rides(user_info["netid"])
    current_time = datetime.now(timezone.utc)
    current_time = current_time.replace(tzinfo=None)

    my_rides = []
    past_my_rides = []

    # Create the mapping for rides array
    for ride in myrides:
        updated_ride = {
            "id": ride[0],
            "admin_netid": ride[1],
            "admin_name": ride[2],
            "admin_email": ride[3],
            "max_capacity": ride[4],
            "origin": ride[5],
            "destination": ride[6],
            "arrival_time": ride[7],
            "creation_time": ride[8],
            "updated_at": ride[9],
            "note": ride[10],
            "current_riders": ride[11],
            "requested_riders": ride[12],
            "phone_number": ride[13],
            "departure_start": ride[14],
            "departure_end": ride[15],
        }

        if updated_ride["arrival_time"] > current_time:
            my_rides.append(updated_ride)
        else:
            past_my_rides.append(updated_ride)

    my_req_rides = []
    past_my_req_rides = []

    for ride in myreqrides:
        updated_ride = {
            "id": ride[0],
            "admin_netid": ride[1],
            "admin_name": ride[2],
            "admin_email": ride[3],
            "max_capacity": ride[4],
            "origin": ride[5],
            "destination": ride[6],
            "arrival_time": ride[7],
            "creation_time": ride[8],
            "updated_at": ride[9],
            "note": ride[10],
            "current_riders": ride[11],
            "request_status": ride[12],
            # only accepted riders get the poster's phone number
            "phone_number": ride[13] if ride[12] == "accepted" else None,
            "departure_start": ride[14],
            "departure_end": ride[15],
        }

        if updated_ride["arrival_time"] > current_time:
            my_req_rides.append(updated_ride)
        else:
            past_my_req_rides.append(updated_ride)

    my_rides.sort(key=lambda ride: ride["arrival_time"])
    past_my_rides.sort(key=lambda ride: ride["arrival_time"], reverse=True)
    my_req_rides.sort(key=lambda ride: ride["arrival_time"])
    past_my_req_rides.sort(key=lambda ride: ride["arrival_time"], reverse=True)

    past_my_req_rides = [
        ride for ride in past_my_req_rides if ride["request_status"] == "accepted"
    ]

    return jsonify(
        {
            "user_info": user_info,
            "upcoming_posted_rides": my_rides,
            "past_posted_rides": past_my_rides,
            "upcoming_requested_rides": my_req_rides,
            "past_requested_rides": past_my_req_rides,
        }
    )


@app.route("/api/addride", methods=["POST"])
def addride():
    """
    Adds a rideshare to the database.

    Parameters:
        capacity: the capacity of the rideshare
        origin: a dictionary containing the origin location
        dest: a dictionary containing the destination location
        arrival_time: a datetime object with the arrival date & time
        phone_number: the poster's US phone number, shown to accepted riders
        note (optional): note with the rideshare
        departure_start, departure_end (optional): ISO times for the window
            the ride leaves in; both or neither, ending by the arrival time

    Returns:
        JSON: a success message and the new ride's ride_id
        400: if the phone number or note is invalid, or unable to create rideshare
    """
    user_info = _cas.authenticate()
    data = request.get_json()
    capacity = data.get("capacity")

    origin_obj = data.get("origin")
    dest_obj = data.get("destination")

    note = (data.get("note") or "").strip()
    if len(note) > NOTE_MAX_LENGTH:
        return (
            jsonify(
                {
                    "success": False,
                    "message": f"Note must be {NOTE_MAX_LENGTH} characters or fewer.",
                }
            ),
            400,
        )

    phone_number = normalize_phone_number(data.get("phone_number"))
    if not phone_number:
        return (
            jsonify(
                {"success": False, "message": "Please enter a valid 10-digit phone number."}
            ),
            400,
        )

    origin_addr = origin_obj["formatted_address"]
    origin_name = origin_obj["name"]
    origin_id = origin_obj["place_id"]

    dest_addr = dest_obj["formatted_address"]
    dest_name = dest_obj["name"]
    dest_id = dest_obj["place_id"]

    origin = {"address": origin_addr, "name": origin_name, "id": origin_id}

    dest = {"address": dest_addr, "name": dest_name, "id": dest_id}

    arrival_time = data.get("arrival_time")

    departure_start, departure_end, window_error = parse_departure_window(
        data.get("departure_start"), data.get("departure_end"), arrival_time
    )
    if window_error:
        return jsonify({"success": False, "message": window_error}), 400

    origin_json = Json(origin)
    dest_json = Json(dest)

    failed = (
        jsonify({"success": False, "message": "Failed to create rideshare."}),
        400,
    )
    try:
        ride_id = database.create_ride(
            user_info["netid"],
            user_info["displayname"],
            user_info["mail"],
            capacity,
            origin_json,
            dest_json,
            arrival_time,
            note,
            phone_number,
            departure_start,
            departure_end,
        )
    except Exception:
        return failed
    if ride_id is None:
        return failed
    return jsonify(
        {
            "success": True,
            "message": "Rideshare successfully created!",
            "ride_id": ride_id,
        }
    )


def parse_iso_time(value):
    """
    Parses an ISO 8601 time like "2026-11-20T21:00:00.000Z" into a UTC
    datetime, or returns None if it's missing or invalid.
    """
    if not isinstance(value, str) or not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def parse_departure_window(start, end, arrival_time):
    """
    Checks an optional departure window. Both ends or neither must be set;
    the window must start before it ends, end by the arrival time, and not
    be over already.

    Returns:
        (start, end, error): ISO strings to store (or None, None), and an
        error message if the window is invalid
    """
    if not start and not end:
        return None, None, None

    start_time = parse_iso_time(start)
    end_time = parse_iso_time(end)
    if not start_time or not end_time:
        return None, None, "Please give both a start and end for the departure window."
    if start_time >= end_time:
        return None, None, "The departure window must start before it ends."
    arrival = parse_iso_time(arrival_time)
    if arrival and end_time > arrival:
        return None, None, "The departure window must end by the arrival time."
    if end_time <= datetime.now(timezone.utc):
        return None, None, "The departure window can't be in the past."
    return start, end, None


def normalize_phone_number(phone_number):
    """
    Strips formatting from a US phone number.

    Returns:
        str: the 10 digits, or None if it isn't a valid US number
    """
    if not isinstance(phone_number, str):
        return None

    digits = "".join(c for c in phone_number if c.isdigit())
    if len(digits) == 11 and digits[0] == "1":
        digits = digits[1:]

    # US area codes and exchanges can't start with 0 or 1
    if len(digits) != 10 or digits[0] in "01" or digits[3] in "01":
        return None
    return digits


@app.route("/api/deleteride", methods=["POST"])
def deleteride():
    """
    Deletes a rideshare from the database and notifies riders of the deletion.

    Parameters:
        rideid: a unique identifier for each rideshare.

    Returns:
        JSON: a success message
        400: if unable to delete rideshare
    """

    user_info = _cas.authenticate()
    data = request.get_json()
    rideid = data.get("rideid")

    try:
        database.delete_ride(str(user_info["netid"]), rideid)
    except:
        return (
            jsonify({"success": False, "message": "Failed to delete rideshare."}),
            400,
        )

    try:
        subject = "🚗 Your Rideshare has been canceled."
        formatted_arrival_time = data.get("formatted_arrival_time")
        origin_name = data.get("origin_name")
        destination_name = data.get("destination_name")
        deleteRideMessage = data.get("deleteRideMessage")
        message = (
            "The rideshare from "
            + origin_name
            + " to "
            + destination_name
            + " scheduled for "
            + formatted_arrival_time
            + " has been canceled.\n"
        )
        if deleteRideMessage:
            message += "Provided reason: " + deleteRideMessage + "\n"
        else:
            message += "No reason provided."

        current_riders = data.get("current_riders")
        for rider in current_riders:
            netid = rider[0]
            mail = rider[2]
            send_email_notification(netid, mail, subject, message, ride_id=rideid)

        return jsonify({"success": True, "message": "Rideshare successfully deleted."})

    except:
        return jsonify({"success": False, "message": "Failed to email rider(s)."}), 400


@app.route("/api/cancelriderequest", methods=["POST"])
def cancelriderequest():
    """
    Deletes the rideshare request from the database.

    Parameters:
        rideid: a unique identifier for each rideshare.

    Returns:
        JSON: a success message
        400: if unable to cancel rideshare request
    """
    user_info = _cas.authenticate()
    data = request.get_json()
    rideid = data.get("rideid")
    try:
        deleted = database.delete_ride_request(str(user_info["netid"]), rideid)
        if not deleted:
            return (
                jsonify(
                    {"success": False, "message": "No pending request to cancel."}
                ),
                400,
            )

        ride = database.get_ride_summary(rideid)
        if ride:
            admin_netid, admin_email, origin_name, destination_name, arrival_time = ride
            subject = (
                "🚗 " + user_info["displayname"] + " canceled their request to join your Rideshare"
            )
            message = (
                user_info["displayname"]
                + " canceled their request to join your Rideshare from "
                + origin_name
                + " to "
                + destination_name
                + " on "
                + format_arrival_time(arrival_time)
                + ".\n"
            )
            send_email_notification(
                admin_netid, admin_email, subject, message, ride_id=rideid
            )

        return jsonify({"success": True, "message": "Rideshare request canceled."})
    except:
        return (
            jsonify({"success": False, "message": "Failed to cancel ride request."}),
            400,
        )


@app.route("/api/searchrides", methods=["GET"])
def searchrides():
    """
    Filters out rides that match the given parameters. One of origin or
    destination must be given.

    Parameters:
        arrival_time (optional): a datetime object
        start_search_time (optional): a datetime object
        origin (optional): the id corresponding to the origin, given by
                           Maps API
        destination (optional): the id corresponding to the destination,
                                given by Maps API

    Returns:
       JSON: user information given by CAS, all rides returned from the
             database that match search criteria, a mapping of available
             and upcoming rideshares that match the search criteria, sorted
             by ascending arrival time
       400: If both origin and destination not provided
    """

    user_info = _cas.authenticate()
    arrival_time = request.args.get("arrival_time")
    start_search_time = request.args.get("start_search_time")
    origin = request.args.get("origin")
    destination = request.args.get("destination")

    if not origin and not destination and not arrival_time and not start_search_time:
        return (
            jsonify(
                {
                    "error": "You must provide at least one of origin, destination, start time, or end time."
                }
            ),
            400,
        )

    rides = database.search_rides(origin, destination, arrival_time, start_search_time)
    ridereqs = database.get_all_my_ride_requests(user_info["netid"])

    current_time = datetime.now(timezone.utc)
    current_time = current_time.replace(tzinfo=None)

    # Create the mapping for rides array
    updated_rides = []
    for ride in rides:
        updated_ride = {
            "id": ride[0],
            "admin_netid": ride[1],
            "admin_name": ride[2],
            "admin_email": ride[3],
            "max_capacity": ride[4],
            "origin": ride[5],
            "destination": ride[6],
            "arrival_time": ride[7],
            "creation_time": ride[8],
            "updated_at": ride[9],
            "current_riders": ride[10],
            "note": ride[11],
            "departure_start": ride[12],
            "departure_end": ride[13],
        }

        if (
            updated_ride["arrival_time"] > current_time
            and len(updated_ride["current_riders"]) < updated_ride["max_capacity"]
        ):
            updated_rides.append(updated_ride)

    updated_rides.sort(key=lambda ride: ride["arrival_time"])

    ridereqs_map = {}
    for ridereq in ridereqs:
        ridereqs_map[ridereq[1]] = ridereq[2]

    return jsonify(
        {"user_info": user_info, "rides": updated_rides, "ridereqs": ridereqs_map}
    )


REQUEST_NOTE_MAX_LENGTH = 300


def format_arrival_time(arrival_time):
    """
    Formats a stored (UTC) arrival time in Eastern time for notification
    text, e.g. "October 30, 2026, 3:00 PM".
    """
    eastern = arrival_time.replace(tzinfo=timezone.utc).astimezone(
        ZoneInfo("America/New_York")
    )
    return eastern.strftime("%B %-d, %Y, %-I:%M %p")


def accept_rider_and_notify(rideid, requester_id, full_name, mail, ride_text):
    """
    Accepts a pending request and notifies the rider.

    Returns True if the rider was newly accepted.
    """
    accepted = database.accept_ride_request(requester_id, full_name, mail, rideid)
    if accepted:
        subject = "🚗 Your request to join a Rideshare was accepted!"
        message = (
            "Your request to join the Rideshare " + ride_text + " was recently accepted!\n"
        )
        send_email_notification(
            requester_id, mail, subject, message, ride_id=rideid
        )
    return accepted


def reject_rider_and_notify(rideid, requester_id, ride_text):
    """
    Rejects a request and notifies the rider.

    Returns True if the request was newly rejected.
    """
    mail = database.reject_ride_request(requester_id, rideid)
    if mail is None:
        return False
    subject = "🚗 Your request to join a Rideshare was declined"
    message = "Your request to join the Rideshare " + ride_text + " was declined.\n"
    send_email_notification(
        requester_id, mail, subject, message, ride_id=rideid
    )
    return True


def remove_rider_and_notify(rideid, requester_id, ride_text):
    """
    Removes an accepted rider and notifies them.

    Returns True if the rider was removed.
    """
    mail = database.remove_rider(requester_id, rideid)
    if mail is None:
        return False
    subject = "🚗 You were removed from a Rideshare"
    message = (
        "You were removed from the Rideshare "
        + ride_text
        + ". You can request to join again from the dashboard.\n"
    )
    send_email_notification(
        requester_id, mail, subject, message, ride_id=rideid
    )
    return True


@app.route("/api/requestride", methods=["POST"])
def requestride():
    """
    Adds a ride request to the database and notifies the rideshare admin.

    Parameters:
        rideid: a unique identifier for each rideshare.

    Returns:
        JSON: a success message
        400: if unable to create or email the rideshare request

    """
    user_info = _cas.authenticate()
    data = request.get_json()
    rideid = data.get("rideid")
    origin_name = data.get("origin_name")
    destination_name = data.get("destination_name")
    formatted_arrival_time = data.get("formatted_arrival_time")
    note = (data.get("note") or "").strip()
    if not rideid:
        return jsonify({"success": False, "message": "Ride ID is required"}), 400
    if len(note) > REQUEST_NOTE_MAX_LENGTH:
        return (
            jsonify(
                {
                    "success": False,
                    "message": f"Note must be {REQUEST_NOTE_MAX_LENGTH} characters or fewer.",
                }
            ),
            400,
        )

    try:
        created = database.create_ride_request(
            str(user_info["netid"]),
            str(user_info["displayname"]),
            str(user_info["mail"]),
            rideid,
            note or None,
        )
        if not created:
            return (
                jsonify(
                    {
                        "success": False,
                        "message": "You already have a request for this rideshare.",
                    }
                ),
                400,
            )

        try:
            admin_info = database.rideid_to_admin_id_email(rideid)
            subject = (
                "🚗 " + user_info["displayname"] + " requested to join your Rideshare!"
            )
            message = (
                user_info["displayname"]
                + " requested to join your Rideshare from "
                + origin_name
                + " to "
                + destination_name
                + " on "
                + formatted_arrival_time
                + "!\n"
            )
            if note:
                message += "Their note: " + note + "\n"
            send_email_notification(
                str(admin_info[0]),
                str(admin_info[1]),
                subject,
                message,
                ride_id=rideid,
            )
        except:
            return (
                jsonify({"success": False, "message": "Failed to email ride request"}),
                400,
            )

        return jsonify({"success": True, "message": "Ride request created!"})
    except:
        return (
            jsonify({"success": False, "message": "Failed to create ride request."}),
            400,
        )


@app.route("/api/batchupdateriderequest", methods=["POST"])
def batchupdateriderequest():
    """
    Handles managing rideshare operations -- acceping/rejecting
    rideshare requests, removing rideshares, changing arrival time,
    capacity, location and/or note of a rideshare. Notifies riders of changes.

    Parameters:
        rideid: a unique identifier for each rideshare
        changed_time (optional): the new rideshare arrival time
        new_capacity (optional): the new rideshare capacity
        new_origin, new_destination (optional): the new rideshare location,
            only allowed when the ride has no riders or pending requests
        new_note (optional): the new rideshare note
        accepted_riders (optional): a list of accepted riders

    Returns:
        JSON: a success message
        400: if unable to perform the updates or send out email notifications
        403: if the user does not own the rideshare

    """

    user_info = _cas.authenticate()

    try:
        data = request.get_json()
        rideid = data.get("rideid")

        lock_info = database.get_ride_admin_and_lock(rideid)
        if not lock_info or lock_info[0] != user_info["netid"]:
            return (
                jsonify({"success": False, "message": "You can't edit this rideshare."}),
                403,
            )

        new_origin = data.get("new_origin")
        new_destination = data.get("new_destination")
        new_note = data.get("new_note")
        if new_origin or new_destination:
            if lock_info[1]:
                return (
                    jsonify(
                        {
                            "success": False,
                            "message": "Location can't change while the rideshare has riders or requests.",
                        }
                    ),
                    400,
                )
            new_origin = to_location(new_origin)
            new_destination = to_location(new_destination)

        changedTime = data.get("changedTime")
        formatted_arrival_time = data.get("formatted_arrival_time")
        origin_name = data.get("origin_name")
        destination_name = data.get("destination_name")
        capacity = data.get("new_capacity")
        new_arrival_time = data.get("new_arrival_time")

        # For time only
        time_subject = "🚗 The Arrival Time of your Rideshare has been changed!"
        time_message = (
            "Your Rideshare from "
            + origin_name
            + " to "
            + destination_name
            + " has changed arrival time to "
            + formatted_arrival_time
            + ".\n"
        )

        ride_text = (
            "from "
            + origin_name
            + " to "
            + destination_name
            + " on "
            + formatted_arrival_time
        )

        # update capacity first, so accepts below are checked against it
        if capacity:
            database.update_capacity(rideid, capacity)

        for rider in data.get("accepting_riders"):
            requester_id = rider.get("requester_id")
            full_name = rider.get("full_name")
            mail = rider.get("mail")
            if accept_rider_and_notify(
                rideid, requester_id, full_name, mail, ride_text
            ):
                database.delete_join_request_notification(
                    user_info["netid"], rideid, full_name
                )

            if changedTime:
                send_email_notification(
                    requester_id, mail, time_subject, time_message, ride_id=rideid
                )

        for rider in data.get("rejecting_riders"):
            requester_id = rider.get("requester_id")
            full_name = rider.get("full_name")
            if reject_rider_and_notify(rideid, requester_id, ride_text):
                database.delete_join_request_notification(
                    user_info["netid"],
                    rideid,
                    full_name or "",
                )

        # The client sends everyone left in "Requests to Join", including riders
        # the poster just removed; only previously accepted riders are affected.
        for rider in data.get("pending_riders"):
            remove_rider_and_notify(rideid, rider.get("requester_id"), ride_text)

        if changedTime:
            database.update_arrival_time(rideid, new_arrival_time)

        if new_origin:
            database.update_location(rideid, Json(new_origin), Json(new_destination))

        if new_note is not None:
            database.update_note(rideid, new_note[:200])

        return jsonify({"success": True, "message": "Rideshare successfully updated!"})
    except:
        return (
            jsonify({"success": False, "message": "Failed to update rideshare."}),
            400,
        )


@app.route("/api/respondtorequest", methods=["POST"])
def respondtorequest():
    """
    Accepts or rejects a single pending ride request. Used by the pending
    requests list on the dashboard. Notifies the rider.

    Parameters:
        rideid: a unique identifier for each rideshare
        requester_id: the netid of the rider who requested to join
        action: "accept" or "reject"

    Returns:
        JSON: a success message
        400: if the request is no longer pending, the ride is full, or
             unable to update
        403: if the user doesn't own the rideshare
    """
    user_info = _cas.authenticate()
    data = request.get_json()
    rideid = data.get("rideid")
    requester_id = data.get("requester_id")
    action = data.get("action")

    if action not in ("accept", "reject") or not rideid or not requester_id:
        return jsonify({"success": False, "message": "Invalid request."}), 400

    ride = database.get_ride_summary(rideid)
    if not ride or ride[0] != user_info["netid"]:
        return (
            jsonify({"success": False, "message": "You can only manage your own rideshares."}),
            403,
        )

    _, _, origin_name, destination_name, arrival_time = ride
    ride_text = (
        "from "
        + origin_name
        + " to "
        + destination_name
        + " on "
        + format_arrival_time(arrival_time)
    )

    try:
        if action == "accept":
            requester = next(
                (
                    r
                    for r in database.get_pending_requests(rideid)
                    if r[0] == requester_id
                ),
                None,
            )
            if requester and accept_rider_and_notify(
                rideid, requester_id, requester[1], requester[2], ride_text
            ):
                database.delete_join_request_notification(
                    user_info["netid"], rideid, requester[1]
                )
                return jsonify({"success": True, "message": "Rider accepted!"})
            return (
                jsonify(
                    {
                        "success": False,
                        "message": "Couldn't accept: the rideshare may be full, or the request was canceled.",
                    }
                ),
                400,
            )

        pending = next(
            (
                r
                for r in database.get_pending_requests(rideid)
                if r[0] == requester_id
            ),
            None,
        )
        if pending and reject_rider_and_notify(rideid, requester_id, ride_text):
            database.delete_join_request_notification(
                user_info["netid"], rideid, pending[1]
            )
            return jsonify({"success": True, "message": "Request rejected."})
        return (
            jsonify({"success": False, "message": "That request is no longer pending."}),
            400,
        )
    except:
        return jsonify({"success": False, "message": "Failed to update request."}), 400


@app.route("/api/notifications", methods=["GET"])
def notifications():
    """ "
    Retrievers a user's notifications.

    Parameters:
        None

    Returns:
        JSON: a mapping of a user's new notifications and old notifications
        400: if CAS authentication exception occurs/cannot authenticate
        500: if database exception occurs
    """
    user_info = _cas.authenticate()
    netid = user_info["netid"]

    if not netid:
        return jsonify({"error": "Missing netid parameter"}), 400

    try:
        response = database.get_user_notifs(netid)
        new_notifs = [notif for notif in response if not notif[4]]
        past_notifs = [notif for notif in response if notif[4] == "read"]
        return jsonify({"new_notifs": new_notifs, "past_notifs": past_notifs}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/readnotification", methods=["POST"])
def mark_as_read():
    """
    Marks a notification as read, i.e. it becomes a past notification

    Parameters:
        notifid: a unique identifier for each notification.

    Returns:
        JSON: a success message
        400: if database exception

    """
    user_info = _cas.authenticate()
    data = request.get_json()
    notif_id = data.get("notif_id")
    try:
        database.read_notification(user_info["netid"], notif_id)
        return jsonify({"success": True, "message": "Notification marked as read"})
    except:
        return (
            jsonify(
                {"success": False, "message": "Failed to mark notification as read"}
            ),
            400,
        )


@app.route("/api/markallread", methods=["POST"])
def mark_all_as_read():
    """
    Marks all of a user's notifications as read, i.e. they become past notifications

    Parameters:
        None

    Returns:
        JSON: a success message
        400: if database exception

    """
    user_info = _cas.authenticate()
    try:
        database.read_all_users_notifications(user_info["netid"])
        return jsonify({"success": True, "message": "All notifications marked as read"})
    except:
        return (
            jsonify(
                {
                    "success": False,
                    "message": "Failed to mark all notifications as read",
                }
            ),
            400,
        )


@app.route("/api/clearnotifications", methods=["POST"])
def clear_notifications():
    """
    Deletes all of a user's notifications

    Parameters:
        None

    Returns:
        JSON: a success message
        400: if database exception

    """
    user_info = _cas.authenticate()
    if database.clear_all_users_notifications(user_info["netid"]):
        return jsonify({"success": True, "message": "Notifications cleared"})
    return (
        jsonify({"success": False, "message": "Failed to clear notifications"}),
        400,
    )


def to_location(location):
    """
    Keeps only the stored fields of a location dict, raising if any are missing.
    """
    return {
        "address": str(location["address"]),
        "name": str(location["name"]),
        "id": str(location["id"]),
    }




def send_email_notification(netid, mail, subject, message, ride_id=None):
    """
    Sends email notifications and stores an in-app alert.

    Parameters:
        netid: netid of recipient
        mail: email address of recipient
        subject: subject of the email
        message: content of the email
        ride_id: optional rideshare id for deep-linking the alert

    Returns:
        JSON: success
        400: unable to send emails
    """

    # Add this message to notifications table. This happens even when emails
    # are off, so in-app notifications work locally too.
    try:
        database.add_notification(netid, subject, message, ride_id=ride_id)
    except Exception as e:
        print(f"Error adding to notifications table: {e}")

    if not app.EMAILS_ON:
        return jsonify({"success": True, "message": "EMAILS_ON set to False"})

    try:
        # if mail is empty for some reason, use netid @ princeton.edu
        if not mail:
            mail = netid + "@princeton.edu"

        from_email = os.environ.get("EMAIL_ADDRESS")
        from_password = os.environ.get("EMAIL_PASSWORD")

        # Set up the email
        msg = MIMEMultipart()
        msg["From"] = from_email
        msg["To"] = mail
        msg["Subject"] = subject
        # Attach the message
        message = message + "Please see details on lift.tigerapps.org\n"
        msg.attach(MIMEText(message, "plain"))

        try:
            # Connect to the SMTP server and send the email
            with smtplib.SMTP("smtp.gmail.com", 587) as server:
                server.starttls()  # Secure the connection
                server.login(from_email, from_password)
                server.send_message(msg)
            return jsonify({"success": True, "message": "Ride request created"})
        except Exception as e:
            print(f"Error sending email to {mail}: {e}")
            return jsonify({"success": False, "message": "Failed to send emails"}), 400

    except Exception as e:
        return jsonify({"success": False, "message": "Failed to send emails"}), 400


if __name__ == "__main__":
    debug = FLASK_ENV == "development"
    if not app._got_first_request:
        database.database_setup()
    # 5001 avoids macOS AirPlay Receiver, which occupies port 5000
    port = int(os.environ.get("PORT", 5001))
    app.run(host="0.0.0.0", port=port, debug=debug)
