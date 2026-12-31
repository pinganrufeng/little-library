package com.littlelibrary.xiaoshu;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.media.*;
import android.os.Build;
import java.util.*;

/** Daily reminders. Each one is a real alarm, so it rings on time with the app closed and the screen off. */
public class Bell extends BroadcastReceiver {
    private static final String RING = "ring", LATER = "later", STOP = "stop", CHANNEL = "bell";
    private static SharedPreferences kept(Context c) { return c.getSharedPreferences("bells", 0); }
    private static PendingIntent at(Context c, String what, int id) { return PendingIntent.getBroadcast(c, id, new Intent(c, Bell.class).setAction(what).putExtra("id", id), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
    private static PendingIntent app(Context c, boolean read) { return PendingIntent.getActivity(c, read ? 3 : 2, new Intent(c, MainActivity.class).setAction(read ? "read" : "open").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }

    /** times such as 20:00; words: title, read, later, stop */
    static void set(Context c, List<String> times, List<String> words) {
        for (String t : split(kept(c).getString("times", ""))) c.getSystemService(AlarmManager.class).cancel(at(c, RING, id(t)));
        kept(c).edit().putString("times", String.join(",", times)).putString("words", String.join("\n", words)).apply();
        for (String t : times) next(c, t);
    }
    private static List<String> split(String s) { return s.isEmpty() ? new ArrayList<>() : Arrays.asList(s.split(",")); }
    private static int id(String t) { return 1000 + Integer.parseInt(t.substring(0, 2)) * 60 + Integer.parseInt(t.substring(3)); }
    private static void next(Context c, String t) {
        Calendar d = Calendar.getInstance(); d.set(Calendar.HOUR_OF_DAY, Integer.parseInt(t.substring(0, 2))); d.set(Calendar.MINUTE, Integer.parseInt(t.substring(3))); d.set(Calendar.SECOND, 0); d.set(Calendar.MILLISECOND, 0);
        if (d.getTimeInMillis() <= System.currentTimeMillis() + 1000) d.add(Calendar.DAY_OF_YEAR, 1);
        alarm(c, d.getTimeInMillis(), at(c, RING, id(t)));
    }
    private static void alarm(Context c, long when, PendingIntent p) {
        AlarmManager a = c.getSystemService(AlarmManager.class);
        try { a.setAlarmClock(new AlarmManager.AlarmClockInfo(when, app(c, false)), p); } catch (SecurityException e) { a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, p); }
    }
    static boolean allowed(Context c) { return c.getSystemService(NotificationManager.class).areNotificationsEnabled(); }
    static void quiet(Context c) { c.getSystemService(NotificationManager.class).cancel(7); }

    @Override public void onReceive(Context c, Intent i) {
        String what = String.valueOf(i.getAction()); List<String> times = split(kept(c).getString("times", ""));
        if (what.equals(STOP)) { quiet(c); return; }
        if (what.equals(LATER)) { quiet(c); alarm(c, System.currentTimeMillis() + 600_000, at(c, RING, 999)); return; }
        for (String t : times) next(c, t); // tomorrow's, or all of them after a restart
        if (!what.equals(RING)) return;
        String[] w = kept(c).getString("words", "Time to read\nRead\nIn 10 minutes\nStop").split("\n");
        NotificationManager n = c.getSystemService(NotificationManager.class); NotificationChannel ch = new NotificationChannel(CHANNEL, "Daily reminders", NotificationManager.IMPORTANCE_HIGH);
        android.net.Uri tone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM); if (tone == null) tone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        ch.setSound(tone, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()); ch.enableVibration(true); ch.setVibrationPattern(new long[]{0, 500, 400, 500, 1200}); ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC); n.createNotificationChannel(ch);
        Notification x = new Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.bar).setColor(Color.rgb(107, 47, 217)).setContentTitle(w[0]).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC).setAutoCancel(true).setTimeoutAfter(60_000)
            .setContentIntent(app(c, true)).setDeleteIntent(at(c, STOP, 5)).addAction(new Notification.Action.Builder(null, w[1], app(c, true)).build()).addAction(new Notification.Action.Builder(null, w[2], at(c, LATER, 6)).build()).addAction(new Notification.Action.Builder(null, w[3], at(c, STOP, 5)).build()).build();
        x.flags |= Notification.FLAG_INSISTENT; // rings again and again until it is answered, for one minute at most
        n.notify(7, x);
    }
}
