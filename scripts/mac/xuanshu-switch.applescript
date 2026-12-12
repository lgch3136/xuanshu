on isXuanshuProject(projectDir)
  set manifestPath to quoted form of (projectDir & "/package.json")
  try
    do shell script "test -f " & quoted form of (projectDir & "/scripts/lan-server.mjs")
    set projectName to do shell script "/usr/bin/plutil -extract name raw -o - " & manifestPath
    set repoName to do shell script "/usr/bin/plutil -extract repository raw -o - " & manifestPath
    considering case
      return projectName is "xuanshu" and repoName is "github:lgch3136/xuanshu"
    end considering
  on error
    return false
  end try
end isXuanshuProject

on runLan(projectDir, actionName)
  if not my isXuanshuProject(projectDir) then error "无法确认玄枢项目。"
  set runtimePath to "/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
  return do shell script "cd " & quoted form of projectDir & " && PATH=" & quoted form of runtimePath & " npm run --silent " & quoted form of actionName
end runLan

on publicOrigins(statusText)
  set localBase to ""
  set mobileBase to ""
  repeat with statusLine in paragraphs of statusText
    if statusLine starts with "Local: http://localhost:" or statusLine starts with "Local: http://127.0.0.1:" then
      set localBase to text 8 thru -1 of statusLine
    else if mobileBase is "" and statusLine starts with "LAN:" then
      set urlStart to offset of "http://" in statusLine
      if urlStart > 0 then set mobileBase to text urlStart thru -1 of statusLine
    end if
  end repeat
  if localBase is "" then error "未取得本机地址。"
  if localBase starts with "http://127." or mobileBase starts with "http://127." or mobileBase starts with "http://localhost:" then set mobileBase to ""
  return {localBase, mobileBase}
end publicOrigins

on run
  set projectRoot to POSIX path of (path to documents folder) & "玄枢/"
  set projectDir to projectRoot & "xuanshu"
  if not my isXuanshuProject(projectDir) then set projectDir to projectRoot & "ziwei-doushu"
  if not my isXuanshuProject(projectDir) then
    display dialog "找不到可确认身份的玄枢项目，未执行服务命令。" buttons {"知道了"} default button "知道了"
    return
  end if

  try
    set statusText to my runLan(projectDir, "lan:status")
    set starting to statusText starts with "LAN server is not running."
    if starting then
      set statusText to my runLan(projectDir, "lan:start")
    else if statusText does not start with "LAN server is running " then
      error "无法确认服务状态。"
    end if
    set {localBase, mobileBase} to my publicOrigins(statusText)

    if not starting then
      set actions to {"关闭服务", "打开页面"}
      if mobileBase is not "" then set actions to {"关闭服务", "复制手机地址", "打开页面"}
      set actionButton to button returned of (display dialog "玄枢服务正在运行。请选择要做的事。" buttons actions default button "打开页面")

      if actionButton is "关闭服务" then
        try
          my runLan(projectDir, "lan:stop")
        on error
          display dialog "停止失败，服务可能仍在运行。请重新打开开关重试。" buttons {"知道了"} default button "知道了"
          return
        end try
        display notification "玄枢服务已关闭" with title "玄枢开关"
        return
      end if

      if actionButton is "复制手机地址" and mobileBase is not "" then
        set mobileUrl to my runLan(projectDir, "lan:share")
        if mobileUrl does not start with (mobileBase & "/api/ai/access?") or (count paragraphs of mobileUrl) is not 1 then error "手机地址已变更。"
        set the clipboard to mobileUrl
        display dialog "手机地址已复制，包含本地授权，仅限可信设备使用。" buttons {"知道了"} default button "知道了"
        return
      end if
    end if

    set localUrl to my runLan(projectDir, "lan:url")
    if localUrl does not start with (localBase & "/api/ai/access?") or (count paragraphs of localUrl) is not 1 then error "本机地址已变更。"
    open location localUrl
    if starting then display notification "玄枢服务已启动" with title "玄枢开关"
  on error number errorNumber
    if errorNumber is not -128 then display dialog "无法完成操作，请检查项目目录、端口及服务状态后重试。" buttons {"知道了"} default button "知道了"
  end try
end run
