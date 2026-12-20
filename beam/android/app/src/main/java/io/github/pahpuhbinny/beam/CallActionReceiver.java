package io.github.pahpuhbinny.beam;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Handles the Decline, Hang up and Go offline buttons in Beam's notifications. */
public class CallActionReceiver extends BroadcastReceiver {

    static final String ACTION_DECLINE = "io.github.pahpuhbinny.beam.DECLINE";
    static final String ACTION_HANGUP = "io.github.pahpuhbinny.beam.HANGUP";
    static final String ACTION_QUIT = "io.github.pahpuhbinny.beam.QUIT";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        MainActivity activity = MainActivity.current();

        if (ACTION_QUIT.equals(action)) {
            if (activity != null) activity.quit();
            else BeamService.stop(context);
            return;
        }
        if (activity == null) {
            // Beam was closed; nothing to decline or hang up.
            Notifications.cancelIncoming(context);
            BeamService.stop(context);
            return;
        }
        if (ACTION_DECLINE.equals(action)) {
            activity.sendToPage("decline");
        } else if (ACTION_HANGUP.equals(action)) {
            activity.sendToPage("hangup");
        }
    }
}
