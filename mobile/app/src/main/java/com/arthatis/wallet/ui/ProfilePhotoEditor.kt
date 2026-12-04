package com.arthatis.wallet.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.arthatis.wallet.AppViewModel
import com.arthatis.wallet.photo.ProfilePhoto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Profile photo editor for the profile dialog.
 * With a photo: tap the picture to see it large, tap the camera badge to change it, or remove it.
 * Without one: the initial is shown as it is (tapping does nothing) and "Add photo" picks the first picture.
 * Picks go through the system photo picker (no storage permission) and are cropped and scaled before they are saved.
 */
@Composable
fun ProfilePhotoEditor(vm: AppViewModel, name: String, photo: String?) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var zoomed by remember { mutableStateOf(false) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val encoded = withContext(Dispatchers.IO) { ProfilePhoto.fromUri(context, uri) }
            if (encoded == null) vm.say(vm.t("Foto itu tidak bisa dibaca.", "That photo can't be read."))
            else vm.setPhoto(encoded)
        }
    }
    val pick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }

    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // No clip on this box: the camera badge sits on the avatar's edge and must not be cut off.
        Box(Modifier.size(112.dp), contentAlignment = Alignment.BottomEnd) {
            if (photo != null) {
                Avatar(name, 112.dp, modifier = Modifier.clip(CircleShape).clickable { zoomed = true }, photo = photo)
                // Camera badge: a dialog-coloured ring around a primary disc. It is the way to change the picture.
                Box(
                    Modifier.size(36.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceContainerHigh).clickable(onClick = pick),
                    contentAlignment = Alignment.Center,
                ) {
                    Box(Modifier.size(30.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary), contentAlignment = Alignment.Center) {
                        Icon(Icons.Rounded.CameraAlt, contentDescription = null, tint = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(17.dp))
                    }
                }
            } else {
                // Initials only: plain display, no tap action.
                Avatar(name, 112.dp, photo = null)
            }
        }
        if (photo == null) {
            AppButton(tr("Tambah foto", "Add photo"), pick, style = BtnStyle.Tonal, size = BtnSize.M, icon = Icons.Rounded.CameraAlt)
        } else {
            // Delete gets a tinted background, so it reads as a button rather than a link.
            Button(
                onClick = { vm.setPhoto(null) },
                shape = RoundedCornerShape(1000.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.errorContainer,
                    contentColor = MaterialTheme.colorScheme.onErrorContainer,
                ),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
            ) {
                Text(tr("Hapus foto", "Remove photo"), style = MaterialTheme.typography.labelLarge)
            }
        }
    }
    if (zoomed && photo != null) PhotoZoom(photo, name) { zoomed = false }
}

/** Full-size look at the photo: pinch to zoom (up to 4x) and drag. Tapping outside the picture closes it. */
@Composable
private fun PhotoZoom(photo: String, name: String, onClose: () -> Unit) {
    val image = remember(photo) { ProfilePhoto.toImage(photo) }
    var scale by remember { mutableFloatStateOf(1f) }
    var offset by remember { mutableStateOf(Offset.Zero) }
    val transform = rememberTransformableState { zoomChange, panChange, _ ->
        scale = (scale * zoomChange).coerceIn(1f, 4f)
        offset += panChange
    }
    if (image != null) {
        Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false)) {
            Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.92f)).clickable(onClick = onClose), contentAlignment = Alignment.Center) {
                Image(
                    bitmap = image,
                    contentDescription = name,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier
                        .fillMaxWidth(0.92f)
                        .aspectRatio(1f)
                        .graphicsLayer { scaleX = scale; scaleY = scale; translationX = offset.x; translationY = offset.y }
                        .transformable(transform)
                        // A tap on the picture itself does nothing; only a tap outside it closes the viewer.
                        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {},
                )
            }
        }
    }
}
