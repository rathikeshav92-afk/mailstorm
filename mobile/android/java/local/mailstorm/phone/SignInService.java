package local.mailstorm.phone;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.os.*;

/** Keeps the app awake for the minute or two that the user spends on Google's page in the browser. */
public class SignInService extends Service {
  @Override public IBinder onBind(Intent i) { return null; }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("signin", "Signing in", NotificationManager.IMPORTANCE_LOW));
    PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    Notification n = new Notification.Builder(this, "signin").setSmallIcon(R.drawable.mail).setContentTitle("Mailstorm").setContentText("Finish signing in with Google in your browser.").setContentIntent(open).build();
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE); else startForeground(1, n);
    return START_NOT_STICKY;
  }

  @Override public void onTimeout(int id) { stopSelf(); }
}
