"""Checks what people send us. Each function returns a clean value or stops with a clear message."""
from datetime import datetime

from flask import abort, request


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        abort(400, "The request was not valid.")
    return data


def text(data, key, label, low, high):
    value = data.get(key)
    value = value.strip() if isinstance(value, str) else ""
    if "\x00" in value or not low <= len(value) <= high:
        abort(400, f"{label} must be {low} to {high} characters.")
    return value


def whole_number(data, key, label, low, high):
    value = data.get(key)
    if type(value) is not int or not low <= value <= high:
        abort(400, f"{label} must be a whole number from {low} to {high}.")
    return value


def yes_no(data, key, label):
    value = data.get(key)
    if type(value) is not bool:
        abort(400, f"Choose an answer for {label}.")
    return value


def moment(data, key, label):
    try:
        value = datetime.fromisoformat(data.get(key))
    except (TypeError, ValueError):
        abort(400, f"Enter a valid date and time for {label}.")
    if value.tzinfo is None:
        abort(400, f"The time zone is missing for {label}.")
    return value


def coordinate(data, key, limit):
    value = data.get(key)
    if value is None:
        return None
    if type(value) not in (int, float) or not -limit <= value <= limit:
        abort(400, "The shop location is not valid.")
    return value
