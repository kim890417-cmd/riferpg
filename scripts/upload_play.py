import glob
import json
import os
import sys

from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload


def main():
    sa_raw = os.environ.get("PLAY_SERVICE_ACCOUNT_JSON", "").strip()
    if not sa_raw:
        print("ERROR: PLAY_SERVICE_ACCOUNT_JSON secret is empty or missing.")
        sys.exit(1)

    try:
        sa_info = json.loads(sa_raw)
    except json.JSONDecodeError as e:
        print(f"ERROR: PLAY_SERVICE_ACCOUNT_JSON is not valid JSON: {e}")
        sys.exit(1)

    print(f"Service account email: {sa_info.get('client_email', 'UNKNOWN')}")

    package_name = os.environ.get("PACKAGE_NAME", "com.godsaeng.todo.liferpg")
    track = os.environ.get("PLAY_TRACK", "internal")
    status = os.environ.get("PLAY_STATUS", "completed")
    release_notes_ko = os.environ.get("RELEASE_NOTES_KO", "").strip()
    aab_pattern = os.environ.get("AAB_PATTERN", "android/app/build/outputs/bundle/release/*.aab")

    aab_files = sorted(glob.glob(aab_pattern))
    if not aab_files:
        print(f"ERROR: No AAB file found matching {aab_pattern}")
        sys.exit(1)
    aab_path = aab_files[0]
    print(f"Uploading AAB: {aab_path} ({os.path.getsize(aab_path)} bytes) -> {package_name} [{track} / {status}]")

    creds = service_account.Credentials.from_service_account_info(
        sa_info,
        scopes=["https://www.googleapis.com/auth/androidpublisher"],
    )
    service = build("androidpublisher", "v3", credentials=creds)

    edit = service.edits().insert(body={}, packageName=package_name).execute()
    edit_id = edit["id"]
    print(f"Created Play edit: {edit_id}")

    media = MediaFileUpload(aab_path, mimetype="application/octet-stream", resumable=True)
    bundle = (
        service.edits()
        .bundles()
        .upload(packageName=package_name, editId=edit_id, media_body=media)
        .execute()
    )
    version_code = bundle["versionCode"]
    print(f"Uploaded bundle versionCode: {version_code}")

    release_obj = {
        "versionCodes": [str(version_code)],
        "status": status,
    }
    if release_notes_ko:
        release_obj["releaseNotes"] = [
            {
                "language": "ko-KR",
                "text": release_notes_ko,
            }
        ]

    track_body = {
        "track": track,
        "releases": [release_obj],
    }
    service.edits().tracks().update(
        packageName=package_name,
        editId=edit_id,
        track=track,
        body=track_body,
    ).execute()

    commit_res = service.edits().commit(packageName=package_name, editId=edit_id).execute()
    print(f"SUCCESS! Committed edit {commit_res.get('id')} to {track} ({status}).")


if __name__ == "__main__":
    main()
