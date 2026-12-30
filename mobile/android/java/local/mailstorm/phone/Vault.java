package local.mailstorm.phone;

import android.content.Context;
import android.security.keystore.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

/** One file, encrypted with a key that never leaves the phone's own key store. */
class Vault {
  private final File file, temp;
  Vault(Context c) { file = new File(c.getFilesDir(), "mailstorm.dat"); temp = new File(c.getFilesDir(), "mailstorm.tmp"); }

  private static SecretKey key() throws Exception {
    KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
    SecretKey k = (SecretKey) ks.getKey("mailstorm", null);
    if (k != null) return k;
    KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    g.init(new KeyGenParameterSpec.Builder("mailstorm", KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setKeySize(256)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
    return g.generateKey();
  }

  synchronized boolean save(String text) {
    try {
      Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, key());
      byte[] body = c.doFinal(text.getBytes(StandardCharsets.UTF_8));
      try (FileOutputStream o = new FileOutputStream(temp)) { o.write(c.getIV().length); o.write(c.getIV()); o.write(body); o.getFD().sync(); }
      return temp.renameTo(file);
    } catch (Exception e) { return false; }
  }

  synchronized String load() {
    if (!file.exists()) return "";
    try {
      byte[] a = Files.readAllBytes(file.toPath()); int n = a[0];
      Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, a, 1, n));
      return new String(c.doFinal(a, 1 + n, a.length - 1 - n), StandardCharsets.UTF_8);
    } catch (Exception e) { file.renameTo(new File(file.getPath() + ".unreadable")); return ""; }
  }
}
