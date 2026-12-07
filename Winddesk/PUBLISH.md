# Publish and submit

The local repository is prepared on branch `main`. Suggested anonymous repo name: `q6m2zr`.

## Publish the code to GitHub

After signing in to the GitHub CLI on your own account, run these commands from this project folder:

```sh
gh auth login
gh repo create q6m2zr --public --source . --remote origin --push
```

This makes the source public under the GitHub account that signs in. The repository name is random; GitHub will still display the account that owns it.

## Deploy the Docker app to Heroku

Install and sign in to the Heroku CLI, then run:

```sh
heroku login
heroku container:login
heroku create <unique-heroku-app-name> --stack container
git push heroku main
```

After the app is live, open its public URL in an incognito window. Add the URL to the **Deployment URL** section of `README.md`.

## Record and submit

1. Follow `DEMO_SCRIPT.md` to record a customer overview and a technical review. Keep each part under five minutes and the total under ten.
2. Upload the video to YouTube as **Unlisted**. Open the video URL in an incognito window to confirm it plays without signing in.
3. Open the GitHub repo and app URLs in incognito mode and confirm their contents are publicly accessible.
4. Enter the GitHub URL, app URL, and unlisted video URL in the recruiter’s form. The form URL was not included in the supplied brief; use the direct link from the recruiter’s email/document.
5. Do not submit until the unlisted video is uploaded and all three URLs open in incognito mode.
