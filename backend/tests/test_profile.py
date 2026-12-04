"""
Tests for user profiles: the Users row created on login, GET /api/profile and
POST /api/profile.
"""

import os
from datetime import datetime, timedelta, timezone

import pytest
from psycopg2.extras import Json

import database
from conftest import USERS


def login(api, netid):
    """Signs in through /api/login, which creates or refreshes the Users row."""
    response = api.as_user(netid).get("/api/login")
    assert response.status_code == 302
    return response


def get_profile(api, netid):
    response = api.as_user(netid).get("/api/profile")
    assert response.status_code == 200
    return response.get_json()


def save_profile(api, netid, **fields):
    return api.as_user(netid).post("/api/profile", json=fields)


# --- creating the row on login ----------------------------------------------


def test_login_creates_profile_from_cas(api):
    login(api, "rider")

    profile = get_profile(api, "rider")

    assert profile == {
        "netid": "rider",
        "display_name": "Rae Rider",
        "email": "rider@princeton.edu",
        "phone_number": None,
        "class_year": None,
        "rides_completed": 0,
    }


def test_profile_is_created_for_sessions_from_before_profiles(api):
    # no /api/login: the user is already signed in
    profile = get_profile(api, "rider")

    assert profile["display_name"] == "Rae Rider"


# --- saving phone number and class year -------------------------------------


def test_phone_and_class_year_persist_across_logins(api, monkeypatch):
    login(api, "rider")
    response = save_profile(
        api, "rider", phone_number="(609) 555-1234", class_year="2028"
    )
    assert response.get_json()["success"]

    # log out and back in; CAS now reports a different name and email
    api.as_user("rider").get("/api/logout")
    monkeypatch.setitem(
        USERS,
        "rider",
        {"netid": "rider", "displayname": "Rae R. Rider", "mail": "rae@princeton.edu"},
    )
    login(api, "rider")

    profile = get_profile(api, "rider")
    assert profile["phone_number"] == "6095551234"
    assert profile["class_year"] == 2028
    assert profile["display_name"] == "Rae R. Rider"
    assert profile["email"] == "rae@princeton.edu"


def test_save_returns_updated_profile(api):
    response = save_profile(api, "rider", phone_number="609-555-1234", class_year=2027)

    body = response.get_json()
    assert body["success"]
    assert body["profile"]["phone_number"] == "6095551234"
    assert body["profile"]["class_year"] == 2027


def test_empty_values_clear_fields(api):
    save_profile(api, "rider", phone_number="6095551234", class_year="2028")

    save_profile(api, "rider", phone_number="", class_year="")

    profile = get_profile(api, "rider")
    assert profile["phone_number"] is None
    assert profile["class_year"] is None


def test_name_and_email_cannot_be_changed(api):
    save_profile(
        api,
        "rider",
        phone_number="6095551234",
        class_year="2028",
        display_name="Someone Else",
        email="else@princeton.edu",
    )

    profile = get_profile(api, "rider")
    assert profile["display_name"] == "Rae Rider"
    assert profile["email"] == "rider@princeton.edu"


@pytest.mark.parametrize(
    "fields, message",
    [
        ({"phone_number": "123", "class_year": "2028"}, "phone number"),
        ({"phone_number": "", "class_year": "28"}, "four digits"),
        ({"phone_number": "", "class_year": "abcd"}, "four digits"),
        ({"phone_number": "", "class_year": "1950"}, "between"),
    ],
)
def test_invalid_values_are_rejected(api, fields, message):
    save_profile(api, "rider", phone_number="6095551234", class_year="2028")

    response = save_profile(api, "rider", **fields)

    assert response.status_code == 400
    assert message in response.get_json()["message"]
    profile = get_profile(api, "rider")
    assert profile["phone_number"] == "6095551234"
    assert profile["class_year"] == 2028


# --- rides completed ---------------------------------------------------------


def add_ride(admin, hours_from_now):
    place = lambda name: Json({"name": name, "address": "Princeton, NJ", "id": name})
    arrival = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(
        hours=hours_from_now
    )
    database.create_ride(
        admin,
        USERS[admin]["displayname"],
        USERS[admin]["mail"],
        3,
        place("Frist"),
        place("EWR"),
        arrival,
        "",
        "6095551234",
    )
    conn = database.connect()
    with conn.cursor() as cursor:
        cursor.execute("SELECT MAX(id) FROM Rides;")
        ride_id = cursor.fetchone()[0]
    conn.close()
    return ride_id


def join(netid, ride_id):
    user = USERS[netid]
    database.create_ride_request(netid, user["displayname"], user["mail"], ride_id)
    database.accept_ride_request(netid, user["displayname"], user["mail"], ride_id)


def test_rides_completed_counts_past_rides_taken(api):
    past = add_ride("poster", -48)
    join("rider", past)  # counts for poster and rider
    upcoming = add_ride("poster", 48)
    join("rider", upcoming)  # hasn't happened yet
    add_ride("poster", -24)  # nobody joined: not a completed ride

    pending = add_ride("rider2", -12)
    user = USERS["rider"]
    database.create_ride_request("rider", user["displayname"], user["mail"], pending)

    assert get_profile(api, "poster")["rides_completed"] == 1
    assert get_profile(api, "rider")["rides_completed"] == 1
    assert get_profile(api, "rider2")["rides_completed"] == 0


def test_legacy_users_table_is_replaced(api):
    """The pre-2024 Users table has name/email and no profile columns."""
    migration = os.path.join(
        os.path.dirname(database.__file__),
        "migrations",
        "005_users_profile_columns.sql",
    )
    with open(migration) as f:
        repair = f.read()

    conn = database.connect()
    try:
        with conn.cursor() as cursor:
            cursor.execute("ALTER TABLE users RENAME TO users_new_backup")
            cursor.execute(
                """
                CREATE TABLE users (
                    id SERIAL PRIMARY KEY,
                    netid VARCHAR(10) UNIQUE NOT NULL,
                    name VARCHAR(50) NOT NULL,
                    email VARCHAR(50) UNIQUE NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
            cursor.execute(repair)
        conn.commit()

        login(api, "rider")
        profile = get_profile(api, "rider")
        assert profile["display_name"] == "Rae Rider"
        assert profile["email"] == "rider@princeton.edu"
        assert profile["phone_number"] is None
    finally:
        conn.rollback()
        with conn.cursor() as cursor:
            cursor.execute("SELECT to_regclass('public.users_new_backup')")
            if cursor.fetchone()[0]:
                cursor.execute("DROP TABLE IF EXISTS users")
                cursor.execute("ALTER TABLE users_new_backup RENAME TO users")
        conn.commit()
        conn.close()
