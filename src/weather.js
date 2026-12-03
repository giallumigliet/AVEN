const API_URL = "https://api.open-meteo.com/v1/forecast";


// ================================
// WEATHER CODE → ICONA
// ================================

export function getWeatherIcon(code) {

    if (code === 0) return "☀️";
    if ([1, 2].includes(code)) return "🌤️";
    if (code === 3) return "☁️";
    if ([45, 48].includes(code)) return "🌫️";
    if ([51, 53, 55, 56, 57].includes(code)) return "🌦️";
    if ([61, 63, 65, 66, 67].includes(code)) return "🌧️";
    if ([71, 73, 75, 77].includes(code)) return "❄️";
    if ([80, 81, 82].includes(code)) return "🌦️";
    if ([95, 96, 99].includes(code)) return "⚡";

    return "?";
}


// ================================
// RECUPERA METEO
// ================================


export async function getWeather() {

    // POSIZIONE
    const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
            resolve,
            reject,
            {
                enableHighAccuracy: false,
                timeout: 10000,
                maximumAge: 600000
            }
        );
    });

    const lat = position.coords.latitude;
    const lon = position.coords.longitude;


    // URL METEO
    const url =
        `${API_URL}?latitude=${lat}` +
        `&longitude=${lon}` +
        `&hourly=temperature_2m,weather_code,precipitation_probability` +
        `&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,sunrise,sunset` +
        `&forecast_days=7` +
        `&forecast_hours=24` +
        `&timezone=auto`;


    // RICHIESTE IN PARALLELO
    const weatherPromise = fetch(url).then(response => {

        if (!response.ok) {
            throw new Error("Errore nel recupero del meteo");
        }

        return response.json();
    });

    const locationPromise = fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=it`
    ).then(async response => {

        if (!response.ok) {
            throw new Error("Errore nel recupero della località");
        }

        return response.json();
    });


    // ATTENDI ENTRAMBE LE RISPOSTE
    const [data, geoData] = await Promise.all([
        weatherPromise,
        locationPromise
    ]);


    // NOME LOCALITÀ
    const address = geoData.address || {};

    data.location =
        address.city ||
        address.town ||
        address.village ||
        address.municipality ||
        "";

    
    // INFORMAZIONI PER LE NEWS
    data.newsLocation = {
        city: data.location,
        region: address.state || address.county || "",
        country: address.country || "",
        countryCode: address.country_code || ""
    };

    return data;
}



// ================================
// DATI ORARI
// +1 +2 +3 +5 +8... ORE
// ================================


export function getHourlyPreview(data) {

    const offsets = [1, 2, 3, 5, 7, 9, 12, 14];

    const now = new Date();

    // Usa il fuso orario restituito da Open-Meteo
    const timezone = data.timezone;

    const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hourCycle: "h23"
    });

    return offsets.map(offset => {

        const targetTime = new Date(
            now.getTime() + offset * 60 * 60 * 1000
        );

        const parts = formatter.formatToParts(targetTime);

        const values = {};
        parts.forEach(part => {
            values[part.type] = part.value;
        });

        const target =
            `${values.year}-${values.month}-${values.day}T${values.hour}`;

        const index = data.hourly.time.findIndex(time =>
            time.startsWith(target)
        );

        if (index === -1) return null;

        const code = data.hourly.weather_code[index];

        return {
            hour: data.hourly.time[index].split("T")[1].slice(0, 5),
            temperature: Math.round(data.hourly.temperature_2m[index]),
            weatherCode: code,
            probability: data.hourly.precipitation_probability[index],
            icon: getWeatherIcon(code)
        };

    }).filter(Boolean);
}


// ================================
// 6 GIORNI SUCCESSIVI
// ================================

export function getNextDays(data) {

    const days = [];

    for (let i = 1; i <= 6; i++) {

        const code = data.daily.weather_code[i];

        const date = new Date(
            data.daily.time[i] + "T12:00:00"
        );


        days.push({

            date: data.daily.time[i],

            day: date.toLocaleDateString(
                "it-IT",
                {
                    weekday: "short"
                }
            ),

            min:
                Math.round(
                    data.daily.temperature_2m_min[i]
                ),

            max:
                Math.round(
                    data.daily.temperature_2m_max[i]
                ),

            weatherCode: code,

            probability: data.daily.precipitation_probability_max[i],

            icon: getWeatherIcon(code)

        });

    }

    return days;
}


// ================================
// TEMPERATURA / ICONA ATTUALE
// ================================

export function getCurrentWeather(data) {

    const now = new Date();

    const currentHour =
        now.getHours();


    const index =
        data.hourly.time.findIndex(time => {

            const hour = Number(
                time.split("T")[1].split(":")[0]
            );

            return hour === currentHour;

        });


    if (index === -1) {
        return null;
    }


    const code =
        data.hourly.weather_code[index];


    return {

        temperature:
            Math.round(
                data.hourly.temperature_2m[index]
            ),

        weatherCode: code,

        icon: getWeatherIcon(code)

    };
}


// ================================
// PIOGGIA O PRECIPITAZIONI OGGI?
// ================================

export function hasPrecipitationToday(data) {

    const today =
        data.daily.time[0];


    const startIndex =
        data.hourly.time.findIndex(
            time => time.startsWith(today)
        );


    if (startIndex === -1) {
        return false;
    }


    // Controlliamo le ore di oggi
    // e vediamo se il weather code indica
    // pioggia / rovesci / temporale.

    for (
        let i = startIndex;
        i < startIndex + 24 &&
        i < data.hourly.time.length;
        i++
    ) {

        const code =
            data.hourly.weather_code[i];


        if (
            [51, 53, 55, 56, 57,
             61, 63, 65, 66, 67,
             80, 81, 82,
             95, 96, 99].includes(code)
        ) {

            return true;

        }

    }


    return false;
}
