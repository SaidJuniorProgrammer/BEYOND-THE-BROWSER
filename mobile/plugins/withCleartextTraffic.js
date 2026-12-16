const {
  withAndroidManifest,
  withAppBuildGradle,
  withGradleProperties,
} = require('expo/config-plugins');

/**
 * 1. Permite tráfico HTTP en red LAN local para pruebas del dispositivo físico
 *    contra el backend en la estación de trabajo, manteniendo soporte total HTTPS.
 * 2. Configura CMAKE_OBJECT_PATH_MAX=240 en Windows para que Ninja/CMake abrevien
 *    rutas largas con hash MD5 y nunca excedan el límite de 260 caracteres.
 * 3. Ajusta memoria JVM de Gradle (-Xmx4096m) y arquitecturas 64-bit principales.
 */
module.exports = function withAndroidBuildFixes(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const mainApplication = modConfig.modResults.manifest.application?.[0];
    if (mainApplication && mainApplication.$) {
      mainApplication.$['android:usesCleartextTraffic'] = 'true';
    }
    return modConfig;
  });

  config = withAppBuildGradle(config, (modConfig) => {
    if (
      typeof modConfig.modResults.contents === 'string' &&
      !modConfig.modResults.contents.includes('CMAKE_OBJECT_PATH_MAX')
    ) {
      modConfig.modResults.contents = modConfig.modResults.contents.replace(
        /versionName\s+"[^"]+"/,
        (match) =>
          `${match}\n        externalNativeBuild {\n            cmake {\n                arguments "-DCMAKE_OBJECT_PATH_MAX=240"\n            }\n        }`
      );
    }
    return modConfig;
  });

  config = withGradleProperties(config, (modConfig) => {
    const setProp = (key, value) => {
      const existing = modConfig.modResults.find(
        (item) => item.type === 'property' && item.key === key
      );
      if (existing) {
        existing.value = value;
      } else {
        modConfig.modResults.push({ type: 'property', key, value });
      }
    };
    setProp('org.gradle.jvmargs', '-Xmx4096m -XX:MaxMetaspaceSize=1024m');
    setProp('reactNativeArchitectures', 'arm64-v8a,x86_64');
    return modConfig;
  });

  return config;
};
