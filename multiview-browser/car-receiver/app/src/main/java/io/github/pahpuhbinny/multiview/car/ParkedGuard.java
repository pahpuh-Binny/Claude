package io.github.pahpuhbinny.multiview.car;

import android.content.Context;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.SystemClock;

/**
 * Watches the car's GPS speed so video can be stopped while driving. It never lets video play
 * when the GPS says the car is moving; with no GPS at all it can't tell, and the app asks you to
 * confirm you're parked instead.
 */
final class ParkedGuard implements LocationListener {

    static final int UNKNOWN = SpeedFilter.UNKNOWN;
    static final int PARKED = SpeedFilter.PARKED;
    static final int MOVING = SpeedFilter.MOVING;

    interface Listener {
        void onParkedStateChanged(int state);
    }

    private final LocationManager manager;
    private final Listener listener;
    private final SpeedFilter filter = new SpeedFilter();
    private int reported = UNKNOWN;
    private Location last;
    private boolean running;
    private float lastSpeed = -1;

    ParkedGuard(Context c, Listener l) {
        manager = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        listener = l;
    }

    int state() {
        return filter.state(SystemClock.elapsedRealtime());
    }

    float speedMetersPerSecond() {
        return lastSpeed;
    }

    boolean start() {
        if (running || manager == null) return running;
        try {
            if (!manager.isProviderEnabled(LocationManager.GPS_PROVIDER)) return false;
            manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this);
            running = true;
        } catch (SecurityException e) {
            running = false;
        } catch (RuntimeException e) {
            running = false;
        }
        return running;
    }

    void stop() {
        if (!running || manager == null) return;
        try {
            manager.removeUpdates(this);
        } catch (RuntimeException ignored) {
            // nothing to undo
        }
        running = false;
    }

    @Override
    public void onLocationChanged(Location loc) {
        float speed;
        if (loc.hasSpeed()) {
            speed = loc.getSpeed();
        } else if (last != null && loc.getTime() > last.getTime()) {
            speed = loc.distanceTo(last) / ((loc.getTime() - last.getTime()) / 1000f);
        } else {
            last = loc;
            return;
        }
        last = loc;
        lastSpeed = speed;
        int s = filter.onSpeed(speed, SystemClock.elapsedRealtime());
        if (s != reported) {
            reported = s;
            listener.onParkedStateChanged(s);
        }
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {
    }

    @Override
    public void onProviderEnabled(String provider) {
    }

    @Override
    public void onProviderDisabled(String provider) {
    }
}
