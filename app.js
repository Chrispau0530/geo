// Geolocalización, mapa Leaflet y seguimiento de un destino de demostración.
(function () {
  'use strict';

  // Cambia estas coordenadas para configurar otro destino (latitud, longitud).
  const DESTINO = {
    lat: 19.4326,
    lng: -99.1332,
    nombre: 'Destino de prueba'
  };
  const RADIO_LLEGADA_METROS = 30;
  const OPCIONES_GEOLOCALIZACION = {
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 0
  };

  const elementoCoordenadas = document.getElementById('coordenadas');
  const elementoMensaje = document.getElementById('mensaje');
  const elementoDistancia = document.getElementById('distancia-destino');
  const botonUbicar = document.getElementById('btn-ubicar');
  const botonIniciar = document.getElementById('btn-iniciar');
  const botonDetener = document.getElementById('btn-detener');

  let mapa = null;
  let marcadorUbicacion = null;
  let watchId = null;
  let yaLlego = false;

  function mostrarMensaje(texto, tipo) {
    elementoMensaje.textContent = texto;
    elementoMensaje.className = 'mensaje' + (tipo ? ' ' + tipo : '');
  }

  function mensajeDeError(error) {
    switch (error.code) {
      case 1:
        return 'Rechazaste el acceso a la ubicación. Permite el acceso desde los ajustes del navegador.';
      case 2:
        return 'La señal satelital o la red no están disponibles. Inténtalo de nuevo.';
      case 3:
        return 'Se agotó el tiempo de espera al obtener la ubicación. Inténtalo de nuevo.';
      default:
        return 'No fue posible obtener la ubicación. Verifica los permisos y vuelve a intentarlo.';
    }
  }

  function calcularDistanciaMetros(lat1, lng1, lat2, lng2) {
    const radioTierra = 6371000;
    const radianes = Math.PI / 180;
    const diferenciaLat = (lat2 - lat1) * radianes;
    const diferenciaLng = (lng2 - lng1) * radianes;
    const a = Math.sin(diferenciaLat / 2) ** 2
      + Math.cos(lat1 * radianes) * Math.cos(lat2 * radianes)
      * Math.sin(diferenciaLng / 2) ** 2;
    return 2 * radioTierra * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function crearMapa(latitud, longitud) {
    if (mapa) {
      mapa.setView([latitud, longitud], 16);
      return;
    }

    if (!window.L) {
      mostrarMensaje('No se pudo cargar Leaflet. Comprueba tu conexión e inténtalo de nuevo.', 'error');
      return;
    }

    mapa = L.map('mapa').setView([latitud, longitud], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(mapa);

    L.marker([DESTINO.lat, DESTINO.lng])
      .addTo(mapa)
      .bindPopup(DESTINO.nombre);
  }

  function actualizarPosicion(posicion, centrarMapa) {
    const latitud = posicion.coords.latitude;
    const longitud = posicion.coords.longitude;
    const punto = [latitud, longitud];

    elementoCoordenadas.textContent = latitud.toFixed(6) + ', ' + longitud.toFixed(6);
    crearMapa(latitud, longitud);
    if (!mapa) {
      return false;
    }

    if (!marcadorUbicacion) {
      marcadorUbicacion = L.marker(punto).addTo(mapa);
    } else {
      marcadorUbicacion.setLatLng(punto);
    }
    marcadorUbicacion.bindPopup('Ubicación actual');
    if (centrarMapa) {
      mapa.setView(punto, 16);
    }
    marcadorUbicacion.openPopup();

    const distancia = calcularDistanciaMetros(
      latitud,
      longitud,
      DESTINO.lat,
      DESTINO.lng
    );
    elementoDistancia.textContent = DESTINO.nombre + ': ' + Math.round(distancia) + ' m de distancia.';

    if (distancia <= RADIO_LLEGADA_METROS && !yaLlego) {
      yaLlego = true;
      mostrarMensaje('¡Has llegado!', 'exito');
      if ('vibrate' in navigator) {
        navigator.vibrate([200, 100, 200]);
      }
    } else if (distancia > RADIO_LLEGADA_METROS && yaLlego) {
      yaLlego = false;
      mostrarMensaje('Ubicación actualizada.', '');
    }
    return true;
  }

  function manejarError(error) {
    mostrarMensaje(mensajeDeError(error), 'error');
  }

  function comprobarSoporte() {
    if (!('geolocation' in navigator)) {
      mostrarMensaje('Este navegador no es compatible con la geolocalización.', 'error');
      return false;
    }
    if (!window.isSecureContext) {
      mostrarMensaje('La ubicación requiere abrir la aplicación por HTTPS. En una red local usa localhost o HTTPS.', 'error');
      return false;
    }
    return true;
  }

  function crearMapaInicial() {
    if (!window.L) {
      return;
    }

    if (!mapa) {
      mapa = L.map('mapa').setView([DESTINO.lat, DESTINO.lng], 15);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(mapa);
      L.marker([DESTINO.lat, DESTINO.lng])
        .addTo(mapa)
        .bindPopup(DESTINO.nombre);
    }

    window.setTimeout(function () {
      mapa.invalidateSize();
    }, 100);
  }

  crearMapaInicial();
  window.addEventListener('resize', function () {
    if (mapa) {
      mapa.invalidateSize();
    }
  });

  botonUbicar.addEventListener('click', function () {
    if (!comprobarSoporte()) {
      return;
    }
    mostrarMensaje('Solicitando ubicación…', '');
    navigator.geolocation.getCurrentPosition(
      function (posicion) {
        const actualizada = actualizarPosicion(posicion, true);
        if (actualizada && !yaLlego) {
          mostrarMensaje('Ubicación obtenida correctamente.', 'exito');
        }
      },
      manejarError,
      OPCIONES_GEOLOCALIZACION
    );
  });

  botonIniciar.addEventListener('click', function () {
    if (!comprobarSoporte()) {
      return;
    }
    if (watchId !== null) {
      return;
    }

    mostrarMensaje('Iniciando rastreo de ubicación…', '');
    watchId = navigator.geolocation.watchPosition(
      function (posicion) {
        const actualizada = actualizarPosicion(posicion, true);
        if (actualizada && !yaLlego) {
          mostrarMensaje('Rastreo activo: ubicación actualizada.', '');
        }
      },
      manejarError,
      OPCIONES_GEOLOCALIZACION
    );
    botonIniciar.disabled = true;
    botonDetener.disabled = false;
  });

  botonDetener.addEventListener('click', function () {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
    botonIniciar.disabled = false;
    botonDetener.disabled = true;
    mostrarMensaje('Rastreo detenido.', '');
  });
}());
