/* The three system calls that have no public Java equivalent. */
#include <jni.h>
#include <errno.h>
#include <fcntl.h>
#include <sys/ioctl.h>
#include <linux/usbdevice_fs.h>

#ifndef USBDEVFS_GET_SPEED
#define USBDEVFS_GET_SPEED _IO('U', 31)
#endif

/* Speed the kernel negotiated: enum usb_device_speed, or -errno. */
JNIEXPORT jint JNICALL
Java_io_github_pahpuhbinny_cablelab_device_Native_usbSpeed(JNIEnv *env, jclass c, jint fd) {
    int r = ioctl(fd, USBDEVFS_GET_SPEED, NULL);
    return r < 0 ? -errno : r;
}

/* Hands an interface back to its kernel driver after we claimed it. */
JNIEXPORT jint JNICALL
Java_io_github_pahpuhbinny_cablelab_device_Native_reattachDriver(JNIEnv *env, jclass c, jint fd, jint ifno) {
    struct usbdevfs_ioctl cmd = { .ifno = ifno, .ioctl_code = USBDEVFS_CONNECT, .data = NULL };
    int r = ioctl(fd, USBDEVFS_IOCTL, &cmd);
    return r < 0 ? -errno : r;
}

/* Asks the kernel to forget cached pages, so a read-back hits the drive. */
JNIEXPORT jint JNICALL
Java_io_github_pahpuhbinny_cablelab_device_Native_dropCache(JNIEnv *env, jclass c, jint fd) {
    return posix_fadvise(fd, 0, 0, POSIX_FADV_DONTNEED);
}
