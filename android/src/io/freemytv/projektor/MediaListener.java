package io.freemytv.projektor;

import android.service.notification.NotificationListenerService;

/**
 * Kontor: behörigheten att se andra appars mediasessioner (Spotify). Android ger MediaSessionManager.getActiveSessions
 * bara till en app vars NotificationListenerService är påslagen; tjänsten läser inga notiser. Bara i Kontor-appen
 * (android/build.sh tar bort den för de andra). Slås på med adb:
 *   adb shell cmd notification allow_listener io.freemytv.kontor/io.freemytv.projektor.MediaListener
 */
public class MediaListener extends NotificationListenerService {
}
