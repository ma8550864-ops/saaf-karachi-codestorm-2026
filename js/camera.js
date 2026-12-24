
// ==========================================
// SAAF KARACHI - CAMERA MANAGEMENT
// ==========================================

let cameraStream = null;


// 1. OPEN LIVE CAMERA
async function openCamera(videoElement) {

    try {

        if (!videoElement) {
            throw new Error("Camera video element nahi mila.");
        }

        if (!navigator.mediaDevices ||
            !navigator.mediaDevices.getUserMedia) {
            throw new Error("Camera supported nahi hai. HTTPS ya localhost use karein.");
        }

        // Close previous camera stream
        closeCamera();

        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: { ideal: "environment" },
                width: { ideal: 1280 },
                height: { ideal: 720 }
            },
            audio: false
        });

        videoElement.srcObject = cameraStream;

        await videoElement.play();

        return {
            success: true,
            message: "Camera opened successfully."
        };

    } catch (error) {

        closeCamera();

        console.error("Camera Error:", error.message);

        return {
            success: false,
            message: error.message
        };
    }
}


// 2. CAPTURE PHOTO FROM LIVE CAMERA
async function captureCameraPhoto(videoElement) {

    try {

        if (!cameraStream) {
            throw new Error("Please open the camera first.");
        }

        if (!videoElement ||
            !videoElement.videoWidth ||
            !videoElement.videoHeight) {
            throw new Error("Camera abhi ready nahi hai. Dobara try karein.");
        }

        const canvas = document.createElement("canvas");

        canvas.width = videoElement.videoWidth;
        canvas.height = videoElement.videoHeight;

        const context = canvas.getContext("2d");

        if (!context) {
            throw new Error("Photo capture nahi ho saka.");
        }

        context.drawImage(
            videoElement,
            0,
            0,
            canvas.width,
            canvas.height
        );

        const blob = await new Promise((resolve, reject) => {

            canvas.toBlob((result) => {

                if (!result) {
                    reject(new Error("Could not capture photo."));
                    return;
                }

                resolve(result);

            }, "image/jpeg", 0.85);

        });

        const photoFile = new File(
            [blob],
            `saaf-karachi-${Date.now()}.jpg`,
            {
                type: "image/jpeg",
                lastModified: Date.now()
            }
        );

        return {
            success: true,
            file: photoFile
        };

    } catch (error) {

        console.error("Photo Capture Error:", error.message);

        return {
            success: false,
            message: error.message
        };
    }
}


// 3. STOP CAMERA
function closeCamera(videoElement = null) {

    if (cameraStream) {

        cameraStream.getTracks().forEach((track) => {
            track.stop();
        });

        cameraStream = null;
    }

    if (videoElement) {
        videoElement.pause();
        videoElement.srcObject = null;
    }

    console.log("Camera stopped.");
}


// 4. CHECK CAMERA STATUS
function isCameraOpen() {
    return cameraStream !== null &&
        cameraStream.getTracks().some(track =>
            track.readyState === "live"
        );
}


console.log("Saaf Karachi Camera Module Loaded!");
