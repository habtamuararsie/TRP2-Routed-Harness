# Windows Compatibility Check for WSL 2 and Docker Desktop — TRP2 Week 1

**Inspection Date:** 2026-12-09  
**Workspace:** `C:\Users\habta\OneDrive\Documents\GitHub\TRP2-Routed-Harness`  
**Mode:** Strictly read-only PowerShell inspection (no features enabled, no BIOS changes, no restarts, no installations, no Git initialized, no other files modified).

---

## Executive Summary & Conclusions

- **WSL 2 compatibility:** **`BLOCKED`** *(OS edition/build & 15.43 GB total RAM are compatible, but WSL is not installed, a pending Windows restart is active across all three checks, free physical RAM is only `0.61 GB`, and BIOS virtualization / `VirtualMachinePlatform` status are `NOT VERIFIED` without elevation/host CIM access).*
- **Docker Desktop prerequisites:** **`BLOCKED`** *(requires WSL 2 / Windows hypervisor backend + verified BIOS hardware virtualization + cleared pending reboot + `>= 4 GB` free memory headroom).*
- **Actions requiring Administrator privileges:**
  1. Inspecting or enabling `VirtualMachinePlatform` and `Microsoft-Windows-Subsystem-Linux` (`Get-WindowsOptionalFeature -Online`, `dism.exe /Online`, `bcdedit.exe /enum`).
  2. Running `wsl --install` and installing/starting Docker Desktop.
- **Actions potentially requiring a BIOS / UEFI change:**
  - Enabling **Hardware Virtualization** (`Intel VT-x` / `AMD-V (SVM)`) and SLAT in firmware if confirmed disabled on the host (`PF_VIRT_FIRMWARE_21` and `PF_SLAT_20` returned `False`, while `CIM` / `systeminfo` could not verify firmware state inside the sandbox).
- **Single smallest next action:**
  **Complete the pending Windows restart** (`CBS_RebootPending`, `WU_RebootRequired`, `PendingFileRenameOperations` are all `True`), close unnecessary background apps to free `>= 4–6 GB` physical RAM, then check **Task Manager → Performance → CPU → Virtualization** (and run an **Administrator PowerShell** check on `VirtualMachinePlatform`) before installing WSL 2 and Docker Desktop.

---

## Check-by-Check Record (Exact Commands & Observed Outputs)

### 1. Windows Edition, Version, and Build — **`READY`**
- **Exact Commands:**
  ```powershell
  Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion" -ErrorAction SilentlyContinue |
    Select-Object ProductName, EditionID, DisplayVersion, CurrentBuildNumber, UBR, CurrentVersion | Format-List
  [System.Environment]::OSVersion | Format-List
  ```
- **Observed Output:**
  ```text
  ProductName        : Windows 10 Pro
  EditionID          : Professional
  DisplayVersion     : 26H2
  CurrentBuildNumber : 26300
  UBR                : 9974
  CurrentVersion     : 6.3

  Platform      : Win32NT
  ServicePack   :
  Version       : 10.0.26300.0
  VersionString : Microsoft Windows NT 10.0.26300.0
  ```
- **Assessment:** **`READY`** (`Professional` edition, Build `26300`, Version `26H2` — well above WSL 2 / Docker Desktop minimum Windows Pro build requirements).

---

### 2. Hardware Virtualization Status — **`NOT VERIFIED`**
- **Exact Commands:**
  ```powershell
  systeminfo.exe 2>&1 | Select-Object -Last 15
  Get-CimInstance Win32_Processor -ErrorAction Stop | Select-Object Name, VirtualizationFirmwareEnabled, SecondLevelAddressTranslationExtensions, VMMonitorModeExtensions | Format-List
  Get-ComputerInfo -Property HyperVRequirementDataExecutionPreventionAvailable, HyperVRequirementSecondLevelAddressTranslation, HyperVRequirementVirtualizationEnabledInFirmware, HyperVRequirementVMMonitorModeExtensions, CsProcessors -ErrorAction Stop | Format-List
  # Non-CIM Win32 fallback check:
  $sig = '[DllImport("kernel32.dll")] public static extern bool IsProcessorFeaturePresent(uint ProcessorFeature);'
  $k32 = Add-Type -MemberDefinition $sig -Name K32 -Namespace Win32 -PassThru
  "PF_SLAT_20=" + $k32::IsProcessorFeaturePresent(20)
  "PF_VIRT_FIRMWARE_21=" + $k32::IsProcessorFeaturePresent(21)
  ```
- **Observed Output:**
  ```text
  systeminfo exit=1 lines=2
  systeminfo.exe : ERROR: The user name or password is incorrect.
  CIM Win32_Processor error: Access to a CIM resource was not available to the client.
  Get-ComputerInfo error: Access to a CIM resource was not available to the client.
  PF_SLAT_20=False
  PF_VIRT_FIRMWARE_21=False
  ```
- **Assessment:** **`NOT VERIFIED`** (Warning: `PF_SLAT_20` and `PF_VIRT_FIRMWARE_21` both read `False`, which can indicate either disabled firmware virtualization/SLAT or sandbox/hypervisor masking, and both `CIM` and `systeminfo.exe` failed inside the restricted sandbox). Verify directly via **Task Manager → Performance → CPU → Virtualization** or an unsandboxed host PowerShell (`systeminfo`).

---

### 3. Windows Hypervisor & Virtual Machine Platform Features — **`NOT VERIFIED`** *(Requires Elevation)*
- **Exact Commands:**
  ```powershell
  foreach ($fn in @("VirtualMachinePlatform", "Microsoft-Windows-Subsystem-Linux", "HypervisorPlatform", "Microsoft-Hyper-V-All")) {
    Get-WindowsOptionalFeature -Online -FeatureName $fn -ErrorAction Stop
  }
  dism.exe /Online /Get-FeatureInfo /FeatureName:VirtualMachinePlatform 2>&1
  bcdedit.exe /enum 2>&1
  Get-Service -Name LxssManager, vmcompute, hvhost, vmmem* -ErrorAction SilentlyContinue
  # Read-only service registry key check:
  foreach ($svc in @("LxssManager","vmcompute","hvservice","hvboot","WSLService")) { ... }
  ```
- **Observed Output:**
  ```text
  VirtualMachinePlatform error: The requested operation requires elevation.
  Microsoft-Windows-Subsystem-Linux error: The requested operation requires elevation.
  HypervisorPlatform error: The requested operation requires elevation.
  Microsoft-Hyper-V-All error: The requested operation requires elevation.

  Error: 740
  Elevated permissions are required to run DISM.
  Use an elevated command prompt to complete these tasks.

  bcdedit: The boot configuration data store could not be opened. Access is denied.
  Get-Service: Cannot open Service Control Manager on computer '.'. This operation might require other privileges.

  Registry HKLM:\SYSTEM\CurrentControlSet\Services\:
  LxssManager: NOT_FOUND
  vmcompute: EXISTS Start=3 DisplayName=@%systemroot%\system32\vmcompute.exe,-100
  hvservice: EXISTS Start=3 DisplayName=@hvservice.inf,%hvservice.SvcDesc%;Microsoft Hypervisor Service Driver
  hvboot: NOT_FOUND
  WSLService: NOT_FOUND
  ```
- **Assessment:** **`NOT VERIFIED`** for `VirtualMachinePlatform` / `HypervisorPlatform` / `Hyper-V` optional feature enabled state (elevation required: DISM `Error 740`). Registry shows `LxssManager` and `WSLService` absent, while `vmcompute` and `hvservice` service keys exist (`Start=3`).

---

### 4. WSL Installation & Version — **`BLOCKED`** *(Not Installed)*
- **Exact Commands:**
  ```powershell
  wsl.exe --status 2>&1
  wsl.exe --version 2>&1
  ```
- **Observed Output:**
  ```text
  The Windows Subsystem for Linux is not installed. You can install by running 'wsl.exe --install'.
  ```
- **Assessment:** **`BLOCKED`** — WSL 1 / WSL 2 is not currently installed (`wsl.exe` exists at `C:\windows\system32\wsl.exe`, but no WSL installation or version is present).

---

### 5. Pending Windows Restart — **`BLOCKED`** *(Active Pending Reboot)*
- **Exact Commands:**
  ```powershell
  $r1 = Test-Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending"
  $r2 = Test-Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired"
  $r3 = (Get-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager" -Name PendingFileRenameOperations -ErrorAction SilentlyContinue) -ne $null
  "CBS_RebootPending=$r1 WU_RebootRequired=$r2 PendingFileRenameOperations=$r3"
  ```
- **Observed Output:**
  ```text
  CBS_RebootPending=True WU_RebootRequired=True PendingFileRenameOperations=True
  ```
- **Assessment:** **`BLOCKED`** — All three Windows restart-pending indicators are `True`. Installing WSL 2, enabling `VirtualMachinePlatform`, or installing Docker Desktop before rebooting risks installation failure or mid-install reboots.

---

### 6. Current Available Physical Memory — **`BLOCKED`** *(At Inspection Time: `0.61 GB` Free of `15.43 GB`)*
- **Exact Command:**
  ```powershell
  Add-Type -AssemblyName Microsoft.VisualBasic
  $ci = New-Object Microsoft.VisualBasic.Devices.ComputerInfo
  "TotalPhysicalMemory_GB=" + [math]::Round($ci.TotalPhysicalMemory/1GB, 2) + " AvailablePhysicalMemory_GB=" + [math]::Round($ci.AvailablePhysicalMemory/1GB, 2)
  ```
- **Observed Output:**
  ```text
  TotalPhysicalMemory_GB=15.43 AvailablePhysicalMemory_GB=0.61
  ```
- **Assessment:** **`BLOCKED`** right now for launching Docker/WSL 2 containers (`0.61 GB` available vs. `>= 4 GB` required per [TRP2_Week1_The_Routed_Harness_Standalone.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf) p. 6), although hardware total (`15.43 GB`) is sufficient once unnecessary processes are closed or Windows restarts.
