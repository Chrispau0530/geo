// Geolocalizacion, seleccion de destino y seguimiento de ruta.
(function () {
  'use strict';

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
  const botonNavegar = document.getElementById('btn-navegar');
  const botonLimpiar = document.getElementById('btn-limpiar');

  let mapa = null;
  let marcadorUbicacion = null;
  let marcadorDestino = null;
  let lineaRuta = null;
  let origenActual = null;
  let destino = null;
  let watchId = null;
  let yaLlego = false;
  let rutaPendiente = 0;

  function mostrarMensaje(texto, tipo) {
    elementoMensaje.textContent = texto;
    elementoMensaje.className = 'mensaje' + (tipo ? ' ' + tipo : '');
  }

  function mensajeDeError(error) {
    switch (error.code) {
      case 1:
        return 'Rechazaste el acceso a la ubicacion. Permite el acceso desde los ajustes del navegador.';
      case 2:
        return 'La senal satelital o la red no estan disponibles. Intentalo de nuevo.';
      case 3:
        return 'Se agoto el tiempo de espera al obtener la ubicacion. Intentalo de nuevo.';
      default:
        return 'No fue posible obtener la ubicacion. Verifica los permisos y vuelve a intentarlo.';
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

  function comprobarSoporte() {
    if (!('geolocation' in navigator)) {
      mostrarMensaje('Este navegador no es compatible con la geolocalizacion.', 'error');
      return false;
    }
    if (!window.isSecureContext) {
      mostrarMensaje('La ubicacion requiere abrir la aplicacion por HTTPS. En una red local usa localhost o HTTPS.', 'error');
      return false;
    }
    return true;
  }

  function inicializarMapa() {
    if (!window.L) {
      mostrarMensaje('No se pudo cargar Leaflet. Comprueba tu conexion e intentalo de nuevo.', 'error');
      return;
    }

    if (!mapa) {
      mapa = L.map('mapa').setView([19.4326, -99.1332], 15);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(mapa);

      mapa.on('click', function (evento) {
        seleccionarDestino(evento.latlng.lat, evento.latlng.lng);
      });
    }

    window.setTimeout(function () {
      mapa.invalidateSize();
    }, 100);
  }

  function seleccionarDestino(latitud, longitud) {
    destino = { lat: latitud, lng: longitud };
    yaLlego = false;

    if (!marcadorDestino) {
      marcadorDestino = L.marker([latitud, longitud], { draggable: true }).addTo(mapa);
      marcadorDestino.on('dragend', function () {
        const punto = marcadorDestino.getLatLng();
        destino = { lat: punto.lat, lng: punto.lng };
        actualizarRuta();
        actualizarDistancia();
      });
    } else {
      marcadorDestino.setLatLng([latitud, longitud]);
    }
    marcadorDestino.bindPopup('Destino seleccionado').openPopup();

    botonNavegar.disabled = false;
    botonLimpiar.disabled = false;
    elementoDistancia.textContent =
      'Destino: ' + latitud.toFixed(6) + ', ' + longitud.toFixed(6);
    mostrarMensaje('Destino seleccionado. Obtén tu ubicación para calcular la ruta.', 'exito');

    actualizarRuta();
    actualizarDistancia();
  }

  async function actualizarRuta() {
    if (!destino || !origenActual || !window.fetch) {
      dibujarLineaDirecta();
      return;
    }

    const solicitud = ++rutaPendiente;
    const url = 'https://router.project-osrm.org/route/v1/driving/'
      + origenActual.lng + ',' + origenActual.lat + ';'
      + destino.lng + ',' + destino.lat
      + '?overview=full&geometries=geojson';

    try {
      const respuesta = await fetch(url);
      if (!respuesta.ok) {
        throw new Error('No se pudo calcular la ruta.');
      }
      const datos = await respuesta.json();
      if (solicitud !== rutaPendiente || !datos.routes || !datos.routes.length) {
        return;
      }

      const ruta = datos.routes[0];
      if (lineaRuta) {
        lineaRuta.remove();
      }
      lineaRuta = L.geoJSON(ruta.geometry, {
        style: { color: '#2563eb', weight: 5, opacity: 0.9 }
      }).addTo(mapa);

      const distanciaKm = ruta.distance / 1000;
      const minutos = Math.round(ruta.duration / 60);
      elementoDistancia.textContent =
        distanciaKm.toFixed(1) + ' km · aproximadamente ' + minutos + ' min';
    } catch (error) {
      dibujarLineaDirecta();
      mostrarMensaje('Se muestra una ruta directa; el servicio de rutas no respondió.', '');
    }
  }

  function dibujarLineaDirecta() {
    if (!destino || !origenActual) {
      return;
    }
    if (lineaRuta) {
      lineaRuta.remove();
    }
    lineaRuta = L.polyline(
      [[origenActual.lat, origenActual.lng], [destino.lat, destino.lng]],
      { color: '#2563eb', weight: 4, opacity: 0.8, dashArray: '8 8' }
    ).addTo(mapa);
  }

  function actualizarDistancia() {
    if (!destino || !origenActual) {
      return;
    }
    const distancia = calcularDistanciaMetros(
      origenActual.lat,
      origenActual.lng,
      destino.lat,
      destino.lng
    );

    if (distancia <= RADIO_LLEGADA_METROS && !yaLlego) {
      yaLlego = true;
      mostrarMensaje('¡Has llegado al destino!', 'exito');
      if ('vibrate' in navigator) {
        navigator.vibrate([200, 100, 200]);
      }
    } else if (distancia > RADIO_LLEGADA_METROS && yaLlego) {
      yaLlego = false;
      mostrarMensaje('Te has alejado del destino.', '');
    }
  }

  function actualizarPosicion(posicion, centrarMapa) {
    const latitud = posicion.coords.latitude;
    const longitud = posicion.coords.longitude;
    const punto = [latitud, longitud];
    origenActual = { lat: latitud, lng: longitud };

    elementoCoordenadas.textContent = latitud.toFixed(6) + ', ' + longitud.toFixed(6);
    if (!marcadorUbicacion) {
      marcadorUbicacion = L.marker(punto).addTo(mapa);
    } else {
      marcadorUbicacion.setLatLng(punto);
    }
    marcadorUbicacion.bindPopup('Ubicacion actual');

    if (centrarMapa) {
      mapa.setView(punto, 16);
    }

    if (destino) {
      actualizarRuta();
      actualizarDistancia();
    }
    return true;
  }

  function manejarError(error) {
    mostrarMensaje(mensajeDeError(error), 'error');
  }

  botonUbicar.addEventListener('click', function () {
    if (!comprobarSoporte()) {
      return;
    }
    mostrarMensaje('Solicitando ubicacion…', '');
    navigator.geolocation.getCurrentPosition(
      function (posicion) {
        const actualizada = actualizarPosicion(posicion, true);
        if (actualizada && !yaLlego) {
          mostrarMensaje(destino
            ? 'Ubicacion obtenida. Ruta preparada.'
            : 'Ubicacion obtenida. Ahora toca el mapa para elegir el destino.',
          destino ? 'exito' : '');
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

    mostrarMensaje('Iniciando rastreo de ubicacion…', '');
    watchId = navigator.geolocation.watchPosition(
      function (posicion) {
        actualizarPosicion(posicion, true);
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

  botonNavegar.addEventListener('click', function () {
    if (!destino) {
      return;
    }
    let url = 'https://www.google.com/maps/dir/?api=1&destination='
      + destino.lat + ',' + destino.lng
      + '&travelmode=driving';
    if (origenActual) {
      url += '&origin=' + origenActual.lat + ',' + origenActual.lng;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  });

  botonLimpiar.addEventListener('click', function () {
    destino = null;
    yaLlego = false;
    ++rutaPendiente;
    if (marcadorDestino) {
      marcadorDestino.remove();
      marcadorDestino = null;
    }
    if (lineaRuta) {
      lineaRuta.remove();
      lineaRuta = null;
    }
    botonNavegar.disabled = true;
    botonLimpiar.disabled = true;
    elementoDistancia.textContent = 'Toca el mapa para elegir tu destino.';
    mostrarMensaje('Destino eliminado.', '');
  });

  window.addEventListener('resize', function () {
    if (mapa) {
      mapa.invalidateSize();
    }
  });

  inicializarMapa();
}());
