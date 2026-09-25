extends Node2D

const VIEW_SIZE := Vector2(1152, 424)
const SCENE_TOTAL := 18
var scene_index := 1
var player: CharacterBody2D
var world: Node2D
var hint: Label

func _ready() -> void:
	RenderingServer.set_default_clear_color(Color("07131b"))
	_add_input_actions()
	_build_world()
	_build_mobile_controls()

func _process(_delta: float) -> void:
	if player and player.position.x > 1040.0:
		player.position.x = 190.0
		scene_index = mini(scene_index + 1, SCENE_TOTAL)
		_load_background()
		hint.text = "Cena %02d / %02d  •  siga pela trilha" % [scene_index, SCENE_TOTAL]

func _build_world() -> void:
	world = Node2D.new()
	world.name = "World"
	add_child(world)
	var camera := Camera2D.new()
	camera.position = VIEW_SIZE * 0.5
	camera.position_smoothing_enabled = true
	camera.position_smoothing_speed = 5.0
	world.add_child(camera)
	_load_background()

	var ground := StaticBody2D.new()
	ground.position = Vector2(576, 405)
	var shape := CollisionShape2D.new()
	var rectangle := RectangleShape2D.new()
	rectangle.size = Vector2(1400, 55)
	shape.shape = rectangle
	ground.add_child(shape)
	world.add_child(ground)

	player = CharacterBody2D.new()
	player.name = "Nivea"
	player.position = Vector2(190, 320)
	player.set_collision_layer_value(2, true)
	player.set_collision_mask_value(1, true)
	player.set_script(load("res://scripts/player.gd"))
	var player_shape := CollisionShape2D.new()
	var capsule := CapsuleShape2D.new()
	capsule.radius = 18.0
	capsule.height = 80.0
	player_shape.shape = capsule
	player_shape.position = Vector2(0, -34)
	player.add_child(player_shape)
	var marker := Polygon2D.new()
	marker.polygon = PackedVector2Array([Vector2(-18, 0), Vector2(18, 0), Vector2(14, -60), Vector2(-14, -60)])
	marker.color = Color("c43e72")
	player.add_child(marker)
	var glow := PointLight2D.new()
	glow.energy = 0.0
	player.add_child(glow)
	world.add_child(player)

	var canvas := CanvasLayer.new()
	canvas.name = "Interface"
	add_child(canvas)
	hint = Label.new()
	hint.position = Vector2(28, 24)
	hint.text = "Cena 01 / 18  •  siga pela trilha"
	hint.add_theme_color_override("font_color", Color("f4e9d6"))
	hint.add_theme_font_size_override("font_size", 18)
	canvas.add_child(hint)
	var title := Label.new()
	title.position = Vector2(28, 366)
	title.text = "MAIS TRILHA  •  MENOS ESTRESSE"
	title.add_theme_color_override("font_color", Color("ff7433"))
	title.add_theme_font_size_override("font_size", 14)
	canvas.add_child(title)

func _load_background() -> void:
	for child in world.get_children():
		if child is Sprite2D and child.name == "SceneBackground":
			child.queue_free()
	var background := Sprite2D.new()
	background.name = "SceneBackground"
	background.texture = load("res://art/backgrounds/scene-%02d.png" % scene_index)
	background.centered = false
	background.position = Vector2.ZERO
	background.scale = Vector2(VIEW_SIZE.x / 2073.0, VIEW_SIZE.y / 758.0)
	background.z_index = -10
	world.add_child(background)
	world.move_child(background, 0)

func _build_mobile_controls() -> void:
	var canvas := CanvasLayer.new()
	canvas.name = "TouchControls"
	add_child(canvas)
	for data in [["◀", Vector2(24, 330), "touch_left"], ["▶", Vector2(92, 330), "touch_right"], ["↑", Vector2(1060, 330), "touch_jump"]]:
		var button := Button.new()
		button.text = data[0]
		button.position = data[1]
		button.size = Vector2(58, 58)
		button.modulate = Color(1, 1, 1, 0.72)
		button.button_down.connect(_press_action.bind(data[2], true))
		button.button_up.connect(_press_action.bind(data[2], false))
		canvas.add_child(button)

func _press_action(action: String, pressed: bool) -> void:
	var event := InputEventAction.new()
	event.action = action
	event.pressed = pressed
	Input.parse_input_event(event)

func _add_input_actions() -> void:
	for action in ["move_left", "move_right", "jump", "touch_left", "touch_right", "touch_jump"]:
		if not InputMap.has_action(action):
			InputMap.add_action(action)
	var keys := {
		"move_left": [KEY_A, KEY_LEFT],
		"move_right": [KEY_D, KEY_RIGHT],
		"jump": [KEY_SPACE, KEY_W, KEY_UP]
	}
	for action in keys:
		for keycode in keys[action]:
			var key := InputEventKey.new()
			key.physical_keycode = keycode
			InputMap.action_add_event(action, key)
