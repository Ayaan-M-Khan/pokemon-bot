"""
PokeBot Session Login & Cookie Preservation Helper
--------------------------------------------------
Run this script ONCE on your local desktop machine or headed environment.
It will open a real Chromium browser window connected to `./browser_data`.
You can safely log in to your eBay/TCGplayer account, complete any SMS or 2FA challenge,
and close the browser. All authenticated session cookies and localStorage
tokens will be permanently preserved in `./browser_data/`.

You can then copy the `browser_data/` folder directly to your headless Linux VPS!
"""

import asyncio
import os
from playwright.async_api import async_playwright

USER_DATA_DIR = os.path.abspath("./browser_data")


async def launch_login_session():
    print("=" * 70)
    print("POKEBOT ONE-TIME AUTHENTICATED SESSION SETUP")
    print(f"Target Directory: {USER_DATA_DIR}")
    print("=" * 70)
    print("\n1. Launching visible Chromium browser...")
    print("2. Please log into your eBay/TCGplayer account in the opened window.")
    print("3. Complete 2FA and ensure your shipping/payment details are saved.")
    print("4. When you are fully logged in, return to this terminal and press ENTER.\n")

    os.makedirs(USER_DATA_DIR, exist_ok=True)

    async with async_playwright() as p:
        context = await p.chromium.launch_persistent_context(
            user_data_dir=USER_DATA_DIR,
            headless=False,
            viewport={"width": 1280, "height": 800},
            args=[
                "--disable-blink-features=AutomationControlled",
                "--start-maximized"
            ]
        )

        page = await context.new_page()
        print("Navigating to eBay login portal...")
        await page.goto("https://signin.ebay.com/signin/", wait_until="domcontentloaded")

        # Keep alive until user acknowledges login
        input("\n>>> Once you have successfully logged in, press ENTER here to save & exit... ")

        print("\nSaving session cookies and browser storage state...")
        await context.storage_state(path=os.path.join(USER_DATA_DIR, "storage_state.json"))
        await context.close()

    print("\n[SUCCESS] Session credentials and tokens safely preserved in './browser_data'!")
    print("You can now transfer this folder to your VPS or run 'python main.py' headlessly.\n")


if __name__ == "__main__":
    asyncio.run(launch_login_session())
