# Spec: Feature de Subida de Fotos — Etapa 3

**Fecha:** 2026-03-23
**Proyecto:** MejoraCit Mobile
**Estado:** Aprobado

---

## Contexto

`expo-image-picker` está instalado pero sin uso. La tabla `incidents` tiene el campo `media_urls (text[])` sin poblar. Esta spec implementa la subida de una foto opcional por reporte.

---

## Flujo de usuario

```
reportScreen — Paso 1 (grid de categorías)
    ↓ usuario toca una categoría
reportScreen — Paso 2 (confirmación + foto)
    ├── Ícono + nombre de la categoría seleccionada
    ├── Botón "Agregar foto" → Alert: Cámara | Galería | Cancelar
    ├── Preview de la foto seleccionada (si existe)
    └── Botón "Enviar reporte"
```

El mismo archivo `reportScreen.js` controla ambos pasos mediante el estado `selectedCategory`:
- `null` → muestra Paso 1 (grid de categorías)
- objeto categoría → muestra Paso 2 (confirmación + foto)

---

## Cambios

### 1. `app.json` — declarar plugin de `expo-image-picker`

Agregar el plugin en `app.json` para que los builds nativos (EAS Build / `expo run:*`) incluyan los permisos de cámara en iOS (`NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`) y Android (`CAMERA`). Sin esto la app funcionará en Expo Go pero fallará en producción en iOS.

```json
{
  "expo": {
    "plugins": [
      ["expo-image-picker", {
        "cameraPermission": "Permite acceder a la cámara para adjuntar fotos al reporte."
      }]
    ]
  }
}
```

### 2. Supabase Storage — bucket `incident-photos`

Crear bucket público `incident-photos` en Supabase Storage.

- Acceso: **público** (las URLs se almacenan en `media_urls`)
- Política de upload: cualquier usuario (anon + authenticated) puede subir
- Nombre de archivo: `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`
  (combinación para reducir colisiones sin dependencias externas; `upsert: false`)

### 2. `src/screens/reportScreen.js` — agregar Paso 2

#### Import a agregar (primera línea nueva)

```js
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'react-native';
```

> `Image` ya puede estar en el import de `react-native` existente — agregar solo si no está.

#### Estado nuevo

```js
const [selectedCategory, setSelectedCategory] = useState(null); // categoría elegida en paso 1
const [photo, setPhoto] = useState(null);                        // asset de ImagePicker o null
```

#### Paso 1: grid de categorías (comportamiento actual modificado)

En lugar de llamar `handleSendReport(category)` directamente al tocar, llamar `setSelectedCategory(category)` para avanzar al paso 2.

#### Paso 2: pantalla de confirmación

Muestra:
- Ícono + nombre de la categoría (`selectedCategory.name`, `selectedCategory.icon`, `selectedCategory.color`)
- Botón "Agregar foto" que abre un `Alert` con opciones: Cámara, Galería, Cancelar
- Si hay `photo`: mostrar `<Image source={{ uri: photo.uri }} style={{ width: 150, height: 150 }} />` como preview
- Botón "Enviar reporte" → llama `handleSendReport()`
- Botón "← Cambiar categoría" → `setSelectedCategory(null); setPhoto(null)` para volver al paso 1 y limpiar la foto

#### Picker

**API correcta para `expo-image-picker` v17** — usar string `'images'` en lugar del enum deprecated `MediaTypeOptions.Images`:

```js
// Cámara
const result = await ImagePicker.launchCameraAsync({
  mediaTypes: ['images'],
  quality: 0.7,
  allowsEditing: false,
  base64: true,   // necesario para el upload en React Native
});

// Galería
const result = await ImagePicker.launchImageLibraryAsync({
  mediaTypes: ['images'],
  quality: 0.7,
  allowsEditing: false,
  base64: true,   // necesario para el upload en React Native
});
```

Si `result.canceled === false` → `setPhoto(result.assets[0])`.
El asset tiene: `{ uri, base64, width, height, mimeType }`.

#### Upload via base64 (estrategia correcta para React Native)

En React Native, `fetch(uri).blob()` no es confiable en el runtime de Hermes. La estrategia probada es convertir el string base64 a `Uint8Array` y subir el buffer directamente:

```js
const handleSendReport = async () => {
  setLoading(true);
  try {
    let mediaUrls = null;

    if (photo) {
      // 1. Convertir base64 a ArrayBuffer (confiable en Hermes/React Native)
      const base64Data = photo.base64;
      const byteCharacters = atob(base64Data);
      const byteArray = new Uint8Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteArray[i] = byteCharacters.charCodeAt(i);
      }

      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;

      // 2. Subir a Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from('incident-photos')
        .upload(fileName, byteArray, { contentType: 'image/jpeg', upsert: false });

      if (uploadError) throw uploadError;

      // 3. Obtener URL pública
      const { data: { publicUrl } } = supabase.storage
        .from('incident-photos')
        .getPublicUrl(fileName);

      mediaUrls = [publicUrl];
    }

    const { data: { user } } = await supabase.auth.getUser();

    const newReport = {
      type: selectedCategory.type,
      description: `Reporte de ${selectedCategory.name} en Puebla`,
      severity: 'medium',
      status: 'pending',
      lat: latitude,
      lng: longitude,
      location: `POINT(${longitude} ${latitude})`,
      is_anonymous: !user,
      tracking_id: `MC-${Math.floor(1000 + Math.random() * 9000)}`,
      user_id: user ? user.id : null,
      media_urls: mediaUrls,
    };

    const { error } = await supabase.from('incidents').insert([newReport]);
    if (error) throw error;

    Alert.alert("¡Éxito!", "Reporte enviado. Gracias por mejorar Puebla.");
    navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] }));
  } catch (error) {
    Alert.alert("Error", error.message);
  } finally {
    setLoading(false);
  }
};
```

> **Nota:** `atob` está disponible globalmente en Hermes (React Native >= 0.73, este proyecto usa 0.81.5). Como alternativa: `Buffer.from(base64Data, 'base64')` disponible vía la dependencia transitiva `buffer@5.7.1`.

---

## Permisos

### Cámara (iOS + Android)

```js
const { status } = await ImagePicker.requestCameraPermissionsAsync();
if (status !== 'granted') {
  Alert.alert("Permiso denegado", "Necesitas permitir acceso a la cámara.");
  return;
}
```

### Galería

```js
const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
if (status !== 'granted') {
  Alert.alert("Permiso denegado", "Necesitas permitir acceso a la galería.");
  return;
}
```

> **Nota Android 13+ (API 33+):** En dispositivos con Android 13+, `launchImageLibraryAsync` usa el photo picker del sistema, que no requiere permisos de lectura. La llamada a `requestMediaLibraryPermissionsAsync()` retornará `granted` automáticamente sin mostrar prompt al usuario. Esto es comportamiento esperado — no es un fallo.

---

## Política RLS para Storage

```sql
-- Cualquiera puede subir fotos al bucket incident-photos
CREATE POLICY "Cualquiera puede subir fotos"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'incident-photos');

-- Lectura pública
CREATE POLICY "Fotos son públicas"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'incident-photos');
```

---

## Criterios de éxito

- [ ] Al tocar una categoría en paso 1 → se muestra paso 2 (no se envía inmediatamente)
- [ ] El botón "Agregar foto" ofrece: Cámara, Galería, Cancelar
- [ ] Seleccionar foto desde galería/cámara muestra preview en pantalla
- [ ] Enviar reporte sin foto → `media_urls = null` en BD (verificar con `SELECT media_urls FROM incidents ORDER BY created_at DESC LIMIT 1`)
- [ ] Enviar reporte con foto → `media_urls` contiene URL pública de Supabase Storage (verificar misma query)
- [ ] La URL en `media_urls[0]` es accesible (retorna 200 en el browser)
- [ ] El botón "← Cambiar categoría" regresa al paso 1 y limpia la foto seleccionada
- [ ] Permisos de cámara se piden antes de abrirla (en iOS el prompt del sistema aparece)
- [ ] Permisos de galería se piden antes de abrirla (en Android 13+ puede no mostrar prompt — es correcto)
- [ ] Si el upload falla, se muestra error y NO se inserta el reporte en BD

---

## Lo que NO incluye esta etapa

- Mostrar fotos en `homeScreen.js` al ver un incidente (queda para iteración futura)
- Múltiples fotos por reporte
- Compresión o redimensionado de imágenes más allá de `quality: 0.7`
- Eliminación de fotos del bucket si el insert del reporte falla (rollback de storage)
