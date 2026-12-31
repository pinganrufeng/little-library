package com.littlelibrary.xiaoshu;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.media.session.*;
import android.os.*;

/** Keeps the reading going with the screen off, with buttons on the lock screen and the headset. */
public class PlayService extends Service {
    static final String TITLE = "title", LINE = "line", ON = "on";
    private MediaSession session; private PowerManager.WakeLock lock;
    private final BroadcastReceiver unplugged = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { MainActivity.press("pause"); } };

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("read", "Reading aloud", NotificationManager.IMPORTANCE_LOW));
        session = new MediaSession(this, "library");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { MainActivity.press("play"); }
            @Override public void onPause() { MainActivity.press("pause"); }
            @Override public void onSkipToNext() { MainActivity.press("next"); }
            @Override public void onSkipToPrevious() { MainActivity.press("prev"); }
        });
        session.setActive(true);
        lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "library:reading"); lock.setReferenceCounted(false);
        IntentFilter f = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(unplugged, f, RECEIVER_NOT_EXPORTED); else registerReceiver(unplugged, f);
    }

    private Notification.Action action(int icon, String name, String what) {
        PendingIntent p = PendingIntent.getService(this, what.hashCode(), new Intent(this, PlayService.class).setAction(what), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, icon), name, p).build();
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (i == null) { stopSelf(); return START_NOT_STICKY; }
        if (i.getAction() != null) { MainActivity.press(i.getAction()); return START_NOT_STICKY; }
        boolean on = i.getBooleanExtra(ON, true); String title = i.getStringExtra(TITLE), line = i.getStringExtra(LINE);
        session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, line).putString(MediaMetadata.METADATA_KEY_ARTIST, title).build());
        session.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS)
            .setState(on ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f).build());
        PendingIntent open = PendingIntent.getActivity(this, 1, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "read").setSmallIcon(R.drawable.bar).setContentTitle(line).setContentText(title).setContentIntent(open).setOngoing(on).setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(action(android.R.drawable.ic_media_previous, "Back", "prev")).addAction(on ? action(android.R.drawable.ic_media_pause, "Pause", "pause") : action(android.R.drawable.ic_media_play, "Play", "play")).addAction(action(android.R.drawable.ic_media_next, "Next", "next"))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2)).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(1, n);
        if (on) lock.acquire(6 * 3600_000L); else { lock.release(); stopForeground(STOP_FOREGROUND_DETACH_COMPAT()); }
        return START_NOT_STICKY;
    }
    private static int STOP_FOREGROUND_DETACH_COMPAT() { return 2; } // Service.STOP_FOREGROUND_DETACH

    @Override public void onTaskRemoved(Intent i) { stopSelf(); }
    @Override public void onDestroy() { unregisterReceiver(unplugged); lock.release(); session.release(); getSystemService(NotificationManager.class).cancel(1); }
}
