package com.bolsofacil.app.data.storage

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.util.Base64
import androidx.core.content.FileProvider
import androidx.exifinterface.media.ExifInterface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.util.UUID

class ReceiptStorageManager(private val context: Context) {

    private val receiptsDir: File
        get() = File(context.filesDir, "receipts").apply { mkdirs() }

    private val cameraTempDir: File
        get() = File(context.cacheDir, "camera_temp").apply { mkdirs() }

    fun createTempCameraFileAndUri(): Pair<File, Uri> {
        val tempFile = File(cameraTempDir, "cam_${UUID.randomUUID()}.jpg")
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            tempFile,
        )
        return tempFile to uri
    }

    suspend fun saveReceiptFromUri(uri: Uri): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val boundsOptions = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, boundsOptions)
            } ?: error("Não foi possível abrir a imagem selecionada.")

            val sampleSize = calculateInSampleSize(
                width = boundsOptions.outWidth,
                height = boundsOptions.outHeight,
                maxDimension = MAX_IMAGE_DIMENSION,
            )

            val decodeOptions = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            val decoded = context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, decodeOptions)
            } ?: error("Não foi possível decodificar a imagem.")

            val orientation = context.contentResolver.openInputStream(uri)?.use { stream ->
                ExifInterface(stream).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL,
                )
            } ?: ExifInterface.ORIENTATION_NORMAL

            saveOrientedBitmap(decoded, orientation)
        }
    }

    suspend fun saveReceiptFromFile(tempFile: File): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            if (!tempFile.exists() || tempFile.length() == 0L) {
                error("Arquivo de foto não encontrado.")
            }

            val boundsOptions = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(tempFile.absolutePath, boundsOptions)

            val sampleSize = calculateInSampleSize(
                width = boundsOptions.outWidth,
                height = boundsOptions.outHeight,
                maxDimension = MAX_IMAGE_DIMENSION,
            )

            val decodeOptions = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            val decoded = BitmapFactory.decodeFile(tempFile.absolutePath, decodeOptions)
                ?: error("Não foi possível processar a foto capturada.")

            val orientation = ExifInterface(tempFile.absolutePath).getAttributeInt(
                ExifInterface.TAG_ORIENTATION,
                ExifInterface.ORIENTATION_NORMAL,
            )

            saveOrientedBitmap(decoded, orientation).also {
                tempFile.delete()
            }
        }
    }

    suspend fun saveReceiptFromPdfUri(uri: Uri): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val bytes = context.contentResolver.openInputStream(uri)?.use { stream ->
                stream.readBytes()
            } ?: error("Não foi possível ler o arquivo PDF selecionado.")

            if (bytes.isEmpty()) error("Arquivo PDF vazio.")
            if (bytes.size > 12 * 1024 * 1024) {
                error("O arquivo PDF excede o limite de 12 MB.")
            }

            val fileName = "receipt_${UUID.randomUUID()}.pdf"
            val outFile = File(receiptsDir, fileName)
            outFile.writeBytes(bytes)
            fileName
        }
    }

    fun getReceiptFile(fileName: String): File = File(receiptsDir, fileName)

    fun deleteReceipt(fileName: String?) {
        if (fileName.isNullOrBlank()) return
        val file = getReceiptFile(fileName)
        if (file.exists()) {
            file.delete()
        }
    }

    fun getShareUri(fileName: String): Uri? {
        val file = getReceiptFile(fileName)
        if (!file.exists()) return null
        return FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            file,
        )
    }

    fun readReceiptAsBase64(fileName: String?): String? {
        if (fileName.isNullOrBlank()) return null
        val file = getReceiptFile(fileName)
        if (!file.exists() || file.length() == 0L) return null
        return runCatching {
            Base64.encodeToString(file.readBytes(), Base64.NO_WRAP)
        }.getOrNull()
    }

    fun saveReceiptFromBase64(base64Data: String?): String? {
        if (base64Data.isNullOrBlank()) return null
        return runCatching {
            val isPdfHeader = base64Data.startsWith("data:application/pdf", ignoreCase = true)
            val cleaned = base64Data.substringAfter("base64,", base64Data)
            val bytes = Base64.decode(cleaned, Base64.DEFAULT)
            if (bytes.isEmpty()) return null
            val isPdfMagic = bytes.size >= 5 &&
                String(bytes.copyOfRange(0, 5), Charsets.US_ASCII) == "%PDF-"
            val ext = if (isPdfHeader || isPdfMagic) "pdf" else "jpg"
            val fileName = "receipt_${UUID.randomUUID()}.$ext"
            val outFile = File(receiptsDir, fileName)
            outFile.writeBytes(bytes)
            fileName
        }.getOrNull()
    }

    private fun saveOrientedBitmap(bitmap: Bitmap, orientation: Int): String {
        val finalBitmap = applyExifOrientation(bitmap, orientation)
        val fileName = "receipt_${UUID.randomUUID()}.jpg"
        val outFile = File(receiptsDir, fileName)

        try {
            FileOutputStream(outFile).use { fos ->
                finalBitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, fos)
            }
        } finally {
            if (finalBitmap !== bitmap) {
                finalBitmap.recycle()
            }
            bitmap.recycle()
        }
        return fileName
    }

    private fun applyExifOrientation(bitmap: Bitmap, orientation: Int): Bitmap {
        val matrix = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> {
                matrix.postRotate(90f)
                matrix.postScale(-1f, 1f)
            }
            ExifInterface.ORIENTATION_TRANSVERSE -> {
                matrix.postRotate(270f)
                matrix.postScale(-1f, 1f)
            }
            else -> return bitmap
        }
        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    }

    private fun calculateInSampleSize(width: Int, height: Int, maxDimension: Int): Int {
        var inSampleSize = 1
        if (width > maxDimension || height > maxDimension) {
            val halfWidth = width / 2
            val halfHeight = height / 2
            while ((halfWidth / inSampleSize) >= maxDimension || (halfHeight / inSampleSize) >= maxDimension) {
                inSampleSize *= 2
            }
        }
        return inSampleSize.coerceAtLeast(1)
    }

    companion object {
        private const val MAX_IMAGE_DIMENSION = 1600
        private const val JPEG_QUALITY = 85
    }
}
