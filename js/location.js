
// ==========================================
// SAAF KARACHI - LOCATION MANAGEMENT
// ==========================================


// 1. GET USER'S CURRENT GPS LOCATION
function getCurrentLocation() {

    return new Promise((resolve) => {

        if (!navigator.geolocation) {

            resolve({
                success: false,
                message: "Location is not supported by this browser."
            });

            return;
        }

        navigator.geolocation.getCurrentPosition(

            (position) => {

                const latitude = position.coords.latitude;
                const longitude = position.coords.longitude;
                const accuracy = position.coords.accuracy;

                if (
                    !Number.isFinite(latitude) ||
                    !Number.isFinite(longitude)
                ) {
                    resolve({
                        success: false,
                        message: "Invalid GPS coordinates received."
                    });

                    return;
                }

                resolve({
                    success: true,
                    latitude,
                    longitude,
                    accuracy,
                    accurate: accuracy <= 100
                });

            },

            (error) => {

                let message = "Unable to get location.";

                if (error.code === 1) {
                    message = "Please allow location permission.";
                } else if (error.code === 2) {
                    message = "Location is unavailable.";
                } else if (error.code === 3) {
                    message = "Location request timed out.";
                }

                resolve({
                    success: false,
                    message
                });

            },

            {
                enableHighAccuracy: true,
                timeout: 20000,
                maximumAge: 0
            }

        );

    });

}


// 2. GET COMPLAINT LOCATION
async function getComplaintLocation() {

    const location = await getCurrentLocation();

    if (!location.success) {
        return location;
    }

    return {
        success: true,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        accurate: location.accurate
    };

}


console.log("Saaf Karachi Location Module Loaded!");
