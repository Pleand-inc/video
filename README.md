# Video harness

Makes short-form videos for Clevery kitchenware with Claude Code and Premiere Pro. It runs only on a Mac.

## Set up a Mac

1. Install the programs: `brew install node ffmpeg`. Premiere Pro comes from Creative Cloud; the harness was tested with 27.0.1.
2. Get the repository and the connector to Premiere, in the version that was tested:

   ```sh
   git clone https://github.com/Pleand-inc/video.git
   cd video
   npm ci
   ```

3. Quit Premiere, install the connector's panel with `npm run panel`, and start Premiere again. The panel opens by itself; otherwise it is under Window > Extensions > MCP for Adobe Premiere Pro. Installing it also turns on the setting `PlayerDebugMode` of Adobe's panels for your user, which lets Premiere load a panel that Adobe has not signed.
4. Install Google Drive for desktop and sign in with an account that sees the folder `영상편집`. Its files stay online; the harness fetches only what it needs and never changes an original.
5. Ask a member of the team for the key to the team's records, and put it into a file `.env` in this folder, as one line:

   ```
   NEON_RECORDS_URL=postgresql://...
   ```

   The key opens only the database of the records, and can read, write and delete them. The database keeps the text of every changed or deleted record, and this key cannot remove what is kept. Git ignores the file; send the key only through a password manager or a private message. Without it the harness works, with the records of this Mac alone.
6. Turn on the font of the captions, `TDTD구름고딕`, in the app Mewpot Font.
7. Look whether everything is there: `npm run check`. It names what is missing and the command that installs it, and changes nothing.
8. Open Premiere and try the whole way once: `npm run test:premiere`. It takes two to four minutes, works in a temporary folder with projects of its own, and finds what the check cannot see, such as another panel of Premiere that gets in the way. Do not click in Premiere meanwhile. From within Claude Code it runs outside the sandbox.

## Use it

Start `claude` in this folder and trust the folder when asked. The harness loads only from here. Open Premiere before the first request that needs it, since Claude Code's sandbox cannot start it.

Work folders with footage can lie anywhere on the Mac except in the shared Drive.

Several sessions may work at once, on one video or on several: their orders to Premiere line up by themselves. What the team learned from its videos lies in a database (Neon) and is fetched and sent by the harness; `experience/` is only this Mac's copy and never goes to GitHub.

## Update

```sh
git pull
npm ci
npm run check
npm run test:premiere    # with Premiere open
```

When the check says that the panel is out of date, quit Premiere and run `npm run panel` again.

## More

- `CLAUDE.md`: rules, commands and traps
- `docs/harness-design.md`: the design and the reason for each part
