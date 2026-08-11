// Основные объекты Three.js
var scene, camera, renderer;
var terrain, terrainGeometry;
var brushCircle;
var raycaster = new THREE.Raycaster();
var mouse = new THREE.Vector2();
var clock = new THREE.Clock();

// Размер ландшафта и количество вершин в строке
var TERRAIN_SIZE = 100;
var N = 70;

// Объекты, которые пользователь добавил в сцену
var sceneObjects = [];
var selectedObject = null;
var selectionBox = null;
var draggingObject = false;
var painting = false;

// Радиус и сила кисти
var brushRadius = 6;
var brushPower = 0.25;
var brushPoint = new THREE.Vector3();
var brushOnTerrain = false;

// Загруженные шаблоны моделей и анимации птиц
var modelTemplates = {};
var mixers = [];
var loadingModels = {};

var statusElement = document.getElementById('status');

var params = {
    mode: 'Кисть',
    scale: 1,
    rotation: 0,

    addHouse: function () {
        addStaticObject('house', 'models/house.glb', 18);
    },
    addTree: function () {
        addStaticObject('tree', 'models/tree.glb', 13);
    },
    addPalm: function () {
        addStaticObject('palm', 'models/palm.glb', 15);
    },
    addConifer: function () {
        addStaticObject('conifer', 'models/conifer.glb', 15);
    },
    addFence: function () {
        addStaticObject('fence', 'models/fence.glb', 12);
    },
    addBush: function () {
        addStaticObject('bush', 'models/bush.glb', 6);
    },
    addParrot: function () {
        addAnimatedObject('parrot', 'models/animals/Parrot.glb', 5);
    },
    addFlamingo: function () {
        addAnimatedObject('flamingo', 'models/animals/Flamingo.glb', 7);
    },
    addHorse: function () {
        addAnimatedObject('horse', 'models/animals/Horse.glb', 10);
    },
    deleteObject: function () {
        deleteSelectedObject();
    }
};

init();
animate();

function init() {
    scene = new THREE.Scene();

    camera = new THREE.PerspectiveCamera(
        45,
        window.innerWidth / window.innerHeight,
        0.1,
        500
    );
    camera.position.set(75, 65, 75);
    camera.lookAt(new THREE.Vector3(0, 0, 0));

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    // Корректное отображение цветов текстур и материалов
    renderer.outputEncoding = THREE.sRGBEncoding;
    document.getElementById('container').appendChild(renderer.domElement);

    addLights();
    createSky();
    createTerrain();
    createBrush();
    createGUI();

    window.addEventListener('resize', onWindowResize, false);
    renderer.domElement.addEventListener('mousemove', onMouseMove, false);
    renderer.domElement.addEventListener('mousedown', onMouseDown, false);
    renderer.domElement.addEventListener('mouseup', onMouseUp, false);
    renderer.domElement.addEventListener('mouseleave', onMouseUp, false);
    renderer.domElement.addEventListener('wheel', onMouseWheel, { passive: false });
    renderer.domElement.addEventListener('contextmenu', function (event) {
        event.preventDefault();
    });

    updateBrushVisibility();
    setStatus('Готово. Выберите режим работы.');
}

function addLights() {
    // Обычное освещение сцены. Цвета моделей не изменяются кодом.
    var ambient = new THREE.AmbientLight(0x404040);
    scene.add(ambient);

    var light = new THREE.DirectionalLight(0xffffff, 0.9);
    light.position.set(60, 100, 50);
    scene.add(light);
}

function createSky() {
    var texture = new THREE.TextureLoader().load('imgs/starmap.jpg');
    var geometry = new THREE.SphereGeometry(230, 32, 32);
    var material = new THREE.MeshBasicMaterial({
        map: texture,
        side: THREE.BackSide
    });

    var sky = new THREE.Mesh(geometry, material);
    scene.add(sky);
}

function createTerrain() {
    terrainGeometry = new THREE.Geometry();

    for (var z = 0; z < N; z++) {
        for (var x = 0; x < N; x++) {
            var px = x / (N - 1) * TERRAIN_SIZE - TERRAIN_SIZE / 2;
            var pz = z / (N - 1) * TERRAIN_SIZE - TERRAIN_SIZE / 2;
            terrainGeometry.vertices.push(new THREE.Vector3(px, 0, pz));
        }
    }

    for (var row = 0; row < N - 1; row++) {
        for (var column = 0; column < N - 1; column++) {
            var a = row * N + column;
            var b = a + 1;
            var d = (row + 1) * N + column;
            var c = d + 1;

            terrainGeometry.faces.push(new THREE.Face3(a, b, c));
            terrainGeometry.faces.push(new THREE.Face3(a, c, d));

            var u1 = column / (N - 1);
            var u2 = (column + 1) / (N - 1);
            var v1 = row / (N - 1);
            var v2 = (row + 1) / (N - 1);

            terrainGeometry.faceVertexUvs[0].push([
                new THREE.Vector2(u1, v1),
                new THREE.Vector2(u2, v1),
                new THREE.Vector2(u2, v2)
            ]);
            terrainGeometry.faceVertexUvs[0].push([
                new THREE.Vector2(u1, v1),
                new THREE.Vector2(u2, v2),
                new THREE.Vector2(u1, v2)
            ]);
        }
    }

    terrainGeometry.computeFaceNormals();
    terrainGeometry.computeVertexNormals();

    var texture = new THREE.TextureLoader().load('imgs/grasstile.jpg');
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(8, 8);

    var material = new THREE.MeshLambertMaterial({
        map: texture,
        color: 0x465c32,
        side: THREE.DoubleSide
    });

    // renderer.outputEncoding = sRGBEncoding, поэтому обычный hex-цвет
    // без преобразования визуально получается светлее.
    material.color.convertSRGBToLinear();

    terrain = new THREE.Mesh(terrainGeometry, material);
    scene.add(terrain);
}

function createBrush() {
    var geometry = new THREE.CircleGeometry(1, 48);
    geometry.vertices.shift();

    var material = new THREE.LineBasicMaterial({ color: 0xffff00 });
    brushCircle = new THREE.LineLoop(geometry, material);
    brushCircle.rotation.x = -Math.PI / 2;
    brushCircle.scale.set(brushRadius, brushRadius, brushRadius);
    scene.add(brushCircle);
}

function createGUI() {
    var gui = new dat.GUI();
    gui.width = 250;

    gui.add(params, 'mode', ['Кисть', 'Выбор'])
        .name('Режим курсора')
        .onChange(function () {
            painting = false;
            draggingObject = false;
            updateBrushVisibility();
        });

    var addFolder = gui.addFolder('Добавить объект');
    addFolder.add(params, 'addHouse').name('Дом');
    addFolder.add(params, 'addTree').name('Дерево');
    addFolder.add(params, 'addPalm').name('Пальма');
    addFolder.add(params, 'addConifer').name('Хвойное дерево');
    addFolder.add(params, 'addFence').name('Ограда');
    addFolder.add(params, 'addBush').name('Куст');
    addFolder.add(params, 'addParrot').name('Попугай');
    addFolder.add(params, 'addFlamingo').name('Фламинго');
    addFolder.add(params, 'addHorse').name('Лошадь');
    addFolder.open();

    var objectFolder = gui.addFolder('Выбранный объект');

    objectFolder.add(params, 'scale', 0.3, 3, 0.1)
        .name('Масштаб')
        .listen()
        .onChange(function (value) {
            if (selectedObject) {
                selectedObject.scale.set(value, value, value);
                updateSelectionBox();
            }
        });

    objectFolder.add(params, 'rotation', -180, 180, 1)
        .name('Поворот Y')
        .listen()
        .onChange(function (value) {
            if (selectedObject) {
                selectedObject.rotation.y = THREE.MathUtils.degToRad(value);
                updateSelectionBox();
            }
        });

    objectFolder.add(params, 'deleteObject').name('Удалить выбранный');
    objectFolder.open();
}

function updateBrushVisibility() {
    brushCircle.visible = params.mode === 'Кисть';
    if (params.mode === 'Кисть') {
        selectObject(null);
    }
}

function getMouse(event) {
    var rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function getTerrainIntersection(event) {
    getMouse(event);
    raycaster.setFromCamera(mouse, camera);
    var hits = raycaster.intersectObject(terrain, false);
    return hits.length > 0 ? hits[0] : null;
}

function onMouseMove(event) {
    var terrainHit = getTerrainIntersection(event);

    if (terrainHit) {
        brushOnTerrain = true;
        brushPoint.copy(terrainHit.point);

        if (params.mode === 'Кисть') {
            brushCircle.position.copy(terrainHit.point);
            brushCircle.position.y += 0.12;

            if (painting) {
                changeTerrain(terrainHit.point);
            }
        }

        if (params.mode === 'Выбор' && draggingObject && selectedObject) {
            selectedObject.position.x = terrainHit.point.x;
            selectedObject.position.y = terrainHit.point.y;
            selectedObject.position.z = terrainHit.point.z;
            updateSelectionBox();
        }
    } else {
        brushOnTerrain = false;
    }
}

function onMouseDown(event) {
    if (event.button !== 0) return;

    if (params.mode === 'Кисть') {
        painting = true;
        var terrainHit = getTerrainIntersection(event);
        if (terrainHit) changeTerrain(terrainHit.point);
    } else {
        selectObjectUnderMouse(event);
        if (selectedObject) draggingObject = true;
    }
}

function onMouseUp() {
    painting = false;
    draggingObject = false;
}

function onMouseWheel(event) {
    if (params.mode !== 'Кисть') return;

    event.preventDefault();

    if (event.deltaY < 0) brushRadius += 1;
    else brushRadius -= 1;

    brushRadius = Math.max(2, Math.min(18, brushRadius));
    brushCircle.scale.set(brushRadius, brushRadius, brushRadius);
    setStatus('Радиус кисти: ' + brushRadius);
}

function changeTerrain(point) {
    var changed = false;

    for (var i = 0; i < terrainGeometry.vertices.length; i++) {
        var vertex = terrainGeometry.vertices[i];
        var dx = vertex.x - point.x;
        var dz = vertex.z - point.z;
        var distance = Math.sqrt(dx * dx + dz * dz);

        if (distance < brushRadius) {
            // В центре кисти подъём больше, по краям меньше
            var value = (1 - distance / brushRadius) * brushPower;
            vertex.y += value;
            changed = true;
        }
    }

    if (changed) {
        terrainGeometry.computeFaceNormals();
        terrainGeometry.computeVertexNormals();
        terrainGeometry.verticesNeedUpdate = true;
        terrainGeometry.normalsNeedUpdate = true;
    }
}

function selectObjectUnderMouse(event) {
    getMouse(event);
    raycaster.setFromCamera(mouse, camera);

    var hits = raycaster.intersectObjects(sceneObjects, true);

    if (hits.length === 0) {
        selectObject(null);
        return;
    }

    var root = hits[0].object;
    while (root.parent && !root.userData.sceneObject) {
        root = root.parent;
    }

    if (root.userData.sceneObject) selectObject(root);
}

function selectObject(object) {
    selectedObject = object;

    if (selectionBox) {
        scene.remove(selectionBox);
        selectionBox = null;
    }

    if (selectedObject) {
        selectionBox = new THREE.BoxHelper(selectedObject, 0xffff00);
        scene.add(selectionBox);

        params.scale = selectedObject.scale.x;
        params.rotation = THREE.MathUtils.radToDeg(selectedObject.rotation.y);
        setStatus('Объект выбран. Его можно перемещать мышью.');
    }
}

function updateSelectionBox() {
    if (selectionBox) selectionBox.update();
}

function addStaticObject(key, fileName, targetSize) {
    if (modelTemplates[key]) {
        placeObject(modelTemplates[key].clone(true));
        return;
    }

    if (loadingModels[key]) {
        setStatus('Модель уже загружается...');
        return;
    }

    loadingModels[key] = true;
    setStatus('Загрузка модели...');

    var loader = new THREE.GLTFLoader();

    loader.load(
        fileName,
        function (gltf) {
            try {
                var model = gltf.scene;

                // Для статичных моделей используются простые светлые материалы.
                // Так текстуры и цвета хорошо видны без сложной настройки света.
                prepareStaticMaterials(model, key);

                var template = prepareModel(model, targetSize);
                modelTemplates[key] = template;
                loadingModels[key] = false;
                placeObject(template.clone(true));
            } catch (error) {
                console.error(error);
                loadingModels[key] = false;
                setStatus('Ошибка обработки модели.');
            }
        },
        function (xhr) {
            if (xhr.lengthComputable) {
                var percent = Math.round(xhr.loaded / xhr.total * 100);
                setStatus('Загрузка модели: ' + percent + '%');
            }
        },
        function (error) {
            console.error(error);
            loadingModels[key] = false;
            setStatus('Не удалось загрузить модель.');
        }
    );
}



function prepareStaticMaterials(model, key) {
    model.traverse(function (child) {
        if (!child.isMesh) return;

        if (child.geometry && child.geometry.isBufferGeometry &&
            !child.geometry.attributes.normal) {
            child.geometry.computeVertexNormals();
        }

        if (key === 'tree') {
            applySimplePlantMaterial(child, 0x4c6a45, 0x6a4c2b);
        } else if (key === 'palm') {
            applySimplePlantMaterial(child, 0x4f6f50, 0x765536);
        } else if (key === 'bush') {
            applySimpleBushMaterial(child);
        } else if (key === 'fence') {
            setFenceMaterial(child);
        } else {
            makeMaterialsDoubleSided(child);
        }
    });
}

// Для светлых GLB-растений используем простые материалы без исходных
// осветляющих параметров. Так они выглядят по яркости ближе к дому, траве и ограде.
function applySimplePlantMaterial(child, leavesColor, trunkColor) {
    var name = child.name.toLowerCase();
    var isTrunk = name.indexOf('stem') !== -1 ||
                  name.indexOf('trunk') !== -1 ||
                  name.indexOf('wood') !== -1 ||
                  name.indexOf('log') !== -1;

    var material = new THREE.MeshLambertMaterial({
        color: isTrunk ? trunkColor : leavesColor,
        side: THREE.DoubleSide
    });

    // Переводим заданный экранный цвет из sRGB в линейное пространство.
    // Из-за этого растение больше не выглядит выбеленным.
    material.color.convertSRGBToLinear();

    child.material = material;
}

function applySimpleBushMaterial(child) {
    var name = child.name.toLowerCase();
    var isBranch = name.indexOf('002') !== -1 ||
                   name.indexOf('branch') !== -1 ||
                   name.indexOf('stem') !== -1 ||
                   name.indexOf('wood') !== -1;

    var material = new THREE.MeshLambertMaterial({
        color: isBranch ? 0x65482d : 0x4c6541,
        side: THREE.DoubleSide
    });

    material.color.convertSRGBToLinear();
    child.material = material;
}

function setFenceMaterial(child) {
    var materials = Array.isArray(child.material)
        ? child.material
        : [child.material];

    var prepared = [];

    for (var i = 0; i < materials.length; i++) {
        if (!materials[i]) continue;

        var material;

        if (materials[i].map) {
            material = new THREE.MeshLambertMaterial({
                map: materials[i].map,
                color: 0xffffff,
                side: THREE.DoubleSide
            });

            material.map.encoding = THREE.sRGBEncoding;
            material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
            material.map.magFilter = THREE.LinearFilter;
            material.map.minFilter = THREE.LinearMipmapLinearFilter;
            material.map.generateMipmaps = true;
            material.map.needsUpdate = true;
        } else {
            material = new THREE.MeshLambertMaterial({
                color: 0x2e2e2e,
                side: THREE.DoubleSide
            });
        }

        prepared.push(material);
    }

    child.material = Array.isArray(child.material) ? prepared : prepared[0];
}

function cloneFirstMaterial(material) {
    if (Array.isArray(material)) {
        return material[0].clone();
    }
    return material.clone();
}

function makeMaterialsDoubleSided(child) {
    var materials = Array.isArray(child.material)
        ? child.material
        : [child.material];

    var prepared = [];
    for (var i = 0; i < materials.length; i++) {
        if (!materials[i]) continue;
        var material = materials[i].clone();
        material.side = THREE.DoubleSide;
        material.needsUpdate = true;
        prepared.push(material);
    }

    child.material = Array.isArray(child.material) ? prepared : prepared[0];
}

function prepareModel(model, targetSize) {
    model.updateMatrixWorld(true);

    var box = new THREE.Box3().setFromObject(model);
    var size = new THREE.Vector3();
    box.getSize(size);
    var maxSize = Math.max(size.x, size.y, size.z);

    if (maxSize > 0) {
        var scale = targetSize / maxSize;
        model.scale.set(scale, scale, scale);
    }

    model.updateMatrixWorld(true);
    box.setFromObject(model);

    var center = new THREE.Vector3();
    box.getCenter(center);

    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box.min.y;

    var wrapper = new THREE.Group();
    wrapper.add(model);
    return wrapper;
}

function addAnimatedObject(key, fileName, targetSize) {
    if (modelTemplates[key]) {
        placeAnimatedObject(modelTemplates[key]);
        return;
    }

    if (loadingModels[key]) {
        setStatus('Модель уже загружается...');
        return;
    }

    loadingModels[key] = true;
    setStatus('Загрузка анимированной модели...');

    var loader = new THREE.GLTFLoader();

    loader.load(
        fileName,
        function (gltf) {
            try {
                var template = prepareModel(gltf.scene, targetSize);

                modelTemplates[key] = {
                    scene: template,
                    animations: gltf.animations
                };

                loadingModels[key] = false;
                placeAnimatedObject(modelTemplates[key]);
            } catch (error) {
                console.error(error);
                loadingModels[key] = false;
                setStatus('Ошибка обработки анимированной модели.');
            }
        },
        function (xhr) {
            if (xhr.lengthComputable) {
                var percent = Math.round(xhr.loaded / xhr.total * 100);
                setStatus('Загрузка модели: ' + percent + '%');
            }
        },
        function (error) {
            console.error(error);
            loadingModels[key] = false;
            setStatus('Не удалось загрузить анимированную модель.');
        }
    );
}


function placeAnimatedObject(data) {
    var object = data.scene.clone(true);
    placeObject(object);

    if (data.animations && data.animations.length > 0) {
        var mixer = new THREE.AnimationMixer(object);
        mixer.clipAction(data.animations[0]).play();
        mixers.push({
            mixer: mixer,
            object: object
        });
        object.userData.animationMixer = mixer;
    }
}

function placeObject(object) {
    object.position.set(0, getTerrainHeight(0, 0), 0);
    object.userData.sceneObject = true;

    scene.add(object);
    sceneObjects.push(object);
    selectObject(object);
    setStatus('Объект добавлен.');
}

function getTerrainHeight(x, z) {
    // Луч сверху вниз позволяет поставить модель на поверхность
    var origin = new THREE.Vector3(x, 100, z);
    var direction = new THREE.Vector3(0, -1, 0);
    var ray = new THREE.Raycaster(origin, direction);
    var hits = ray.intersectObject(terrain, false);
    return hits.length > 0 ? hits[0].point.y : 0;
}

function deleteSelectedObject() {
    if (!selectedObject) {
        setStatus('Сначала выберите объект.');
        return;
    }

    var index = sceneObjects.indexOf(selectedObject);
    if (index !== -1) sceneObjects.splice(index, 1);

    for (var i = mixers.length - 1; i >= 0; i--) {
        if (mixers[i].object === selectedObject) {
            mixers[i].mixer.stopAllAction();
            mixers.splice(i, 1);
        }
    }

    scene.remove(selectedObject);
    selectObject(null);
    setStatus('Объект удалён.');
}

function setStatus(text) {
    statusElement.textContent = text;
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);

    var delta = clock.getDelta();
    for (var i = 0; i < mixers.length; i++) {
        mixers[i].mixer.update(delta);
    }

    renderer.render(scene, camera);
}
